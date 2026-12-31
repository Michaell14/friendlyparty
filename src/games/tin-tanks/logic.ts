import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { approach, clamp, dampAngle, dist, pushCircleFromBox, separateCircles, stick, wrapAngle } from '@/shared/math';
import { cellOf, cellX, cellY, COLS, PLANS, ROWS, shapeOf, standing, trace, type Leg, type Rect, type Shape } from './plans';

/** Tank and shell sizes, shared with the view. */
export const TANK = 43, SHELL = 9, BIG = 19, MUZZLE = 66, BLAST = 138;
export const ITEMS = ['triple', 'big', 'armour'] as const;
export type Item = (typeof ITEMS)[number];

const SHEET = 23.4, FLIP = 2.4, SPEED = 285, TURN = 9.5, SHELL_SPEED = 550, MAX_SHELLS = 3, RELOAD = 0.24, RESPAWN = 2.5, SAFE = 1.4, MINE_CD = 4.5, MAX_MINES = 2, OVERTIME = 12;

export interface Tank {
  id: Pid; x: number; y: number; ang: number;
  /** on = driving, draw = being drawn at the start of a sheet, dead = a pile of labelled parts */
  st: 'on' | 'draw' | 'dead';
  safe: boolean;
  /** Shells ready to fire, 0..3. */
  ammo: number;
  item: '' | 'triple' | 'big';
  armour: boolean;
  tp: number;
}
export interface Shell { id: number; o: Pid; x: number; y: number; ang: number; big: boolean }
export interface Mine { id: number; o: Pid; x: number; y: number; st: 'new' | 'armed' | 'lit' }
export interface Note { id: number; k: Item; x: number; y: number }
export interface State {
  /** Which sheet lies on the desk (0..2) and which plan is on it. */
  sheet: { n: number; plan: number };
  /** Drywall that has been shot away, by wall number. */
  gone: number[];
  tanks: Tank[]; shells: Shell[]; mines: Mine[]; notes: Note[];
  /** Out in front, and worth an extra point. */
  top: Pid | null;
}

interface Body { v: number; reload: number; mineCd: number; safe: number; back: number; score: number; hits: number; own: number; lost: number; shots: number; banks: number; triple: number; padKey: string }
interface Brain { think: number; goal: number; mine: boolean; shoot: number | null; shootAt: number; dodge: number; dx: number; dy: number; foe: Pid | null; nerve: number; stuck: number; lx: number; ly: number }
interface Flight { vx: number; vy: number; left: number; /** Walls it has come off so far. */ bounces: number; /** Clear of the tank that fired it, and from then on a danger to it. */ away: boolean }

export default defineLogic<State>({
  create(ctx) {
    const order = ctx.rng.shuffle([0, 1, 2]);
    let shape: Shape = shapeOf(order[0]!), walls: Rect[] = shape.walls, reach = reachable(shape);
    const state: State = { sheet: { n: 0, plan: order[0]! }, gone: [], tanks: ctx.players.map((p) => ({ id: p.id, x: 0, y: 0, ang: 0, st: 'on', safe: false, ammo: MAX_SHELLS, item: '', armour: false, tp: 0 })), shells: [], mines: [], notes: [], top: null };
    const bodies = new Map<Pid, Body>(ctx.ids.map((id) => [id, { v: 0, reload: 0, mineCd: 0, safe: 0, back: 0, score: 0, hits: 0, own: 0, lost: 0, shots: 0, banks: 0, triple: 0, padKey: '' }]));
    const brains = new Map<Pid, Brain>(ctx.ids.map((id) => [id, { think: ctx.rng.range(0, 0.5), goal: -1, mine: false, shoot: null, shootAt: 0, dodge: 0, dx: 0, dy: 0, foe: null, nerve: ctx.rng.next(), stuck: 0, lx: 0, ly: 0 }]));
    const flights = new Map<number, Flight>(), fuses = new Map<number, number>();
    const tankOf = (id: Pid) => state.tanks.find((t) => t.id === id)!;
    let nextId = 1, flipping = 0, sheetLeft = SHEET, noteIn = 3, over = false;

    /** Cells that can be reached without breaking anything, so nobody is drawn into a sealed room. */
    function reachable(s: Shape): number[] {
      const seen = new Set([0]), q = [0];
      while (q.length) { const c = q.pop()!; for (let k = 0; k < 4; k++) if (s.side[c * 4 + k]! < 0) { const m = c + STEP[k]!; if (!seen.has(m)) { seen.add(m); q.push(m); } } }
      return [...seen];
    }

    function place() {
      // Spread out: everyone starts in the free cell furthest from those already placed.
      const used: number[] = [ctx.rng.pick(reach)];
      while (used.length < state.tanks.length) {
        let best = 0, bs = -1;
        for (const c of reach) { let d = 1e9; for (const u of used) d = Math.min(d, dist(cellX(c), cellY(c), cellX(u), cellY(u))); d += ctx.rng.range(0, 60); if (d > bs) { bs = d; best = c; } }
        used.push(best);
      }
      ctx.rng.shuffle(used).forEach((c, i) => {
        const t = state.tanks[i]!, b = bodies.get(t.id)!;
        const open = [0, 1, 2, 3].filter((k) => shape.side[c * 4 + k]! < 0);
        Object.assign(t, { x: cellX(c), y: cellY(c), ang: ctx.rng.pick(open) * Math.PI / 2, st: 'on', safe: false, ammo: MAX_SHELLS, item: '', armour: false, tp: t.tp + 1 });
        Object.assign(b, { v: 0, reload: 0, mineCd: 1.5, safe: 0, back: 0, triple: 0 });
      });
    }

    const canMine = (id: Pid) => bodies.get(id)!.mineCd <= 0 && state.mines.reduce((n, m) => n + (m.o === id ? 1 : 0), 0) < MAX_MINES;
    function pads() {
      for (const t of state.tanks) {
        const b = bodies.get(t.id)!, mine = canMine(t.id), key = `${t.item}${mine}`;
        if (key === b.padKey) continue;
        b.padKey = key;
        const spec: ControllerSpec = { kind: 'pad', stick: true, buttons: [{ id: 'a', label: t.item === 'triple' ? 'TRIPLE' : t.item === 'big' ? 'BIG ONE' : 'FIRE' }, { id: 'b', label: 'MINE', disabled: !mine }] };
        ctx.control(t.id, spec);
      }
    }
    const hud = () => ctx.hud({ scores: Object.fromEntries(state.tanks.map((t) => [t.id, bodies.get(t.id)!.score])) });

    function crown() {
      let best = 2, who: Pid | null = null;
      for (const [id, b] of bodies) if (b.score > best) { best = b.score; who = id; } else if (b.score === best) who = null;
      state.top = who;
    }

    const tied = () => { const all = [...bodies.values()].map((b) => b.score), best = Math.max(...all); return all.filter((s) => s === best).length > 1; };
    function points(id: Pid, n: number) { const b = bodies.get(id)!; b.score += n; hud(); crown(); }

    /** `bounces`: how many walls the shell came off first. Off a wall is worth one more. */
    function destroy(t: Tank, by: Pid, how: 'shell' | 'mine', bounces = 0, shell = 0) {
      const b = bodies.get(t.id)!;
      if (t.armour) {
        t.armour = false; t.safe = true; b.safe = 0.6;
        ctx.emit('armour', { id: t.id, x: t.x, y: t.y }); ctx.sfx('clank', { rate: 0.8 }); ctx.sfx('shield'); ctx.buzz(t.id, 'hit');
        return;
      }
      const own = by === t.id, wasTop = state.top === t.id, bank = !own && bounces > 0, n = own ? -1 : (state.sheet.n === 2 ? 2 : 1) * (bank ? 2 : 1) + (wasTop ? 1 : 0);
      t.st = 'dead'; t.item = ''; t.ammo = 0; b.back = RESPAWN; b.lost++; b.v = 0;
      if (own) b.own++; else { bodies.get(by)!.hits++; if (bank) { bodies.get(by)!.banks++; ctx.sfx(bounces > 1 ? 'combo4' : 'combo2', { vol: 0.6 }); } ctx.buzz(by, 'win'); }
      points(by, n);
      ctx.emit('boom', { id: t.id, by, n, x: Math.round(t.x), y: Math.round(t.y), how, top: wasTop && !own, ...(bank ? { b: bounces, s: shell } : {}) });
      ctx.sfx('explosion', { vol: 0.8, rate: ctx.rng.range(0.9, 1.15) }); ctx.sfx('clank', { vol: 0.5, rate: 0.7 });
      ctx.sfx(own ? 'laugh' : wasTop ? 'cheer' : 'ooh', { vol: 0.5 });
      ctx.buzz(t.id, 'lose');
    }

    function breakWall(i: number) {
      if (state.gone.includes(i)) return;
      state.gone = [...state.gone, i];
      walls = standing(shape, state.gone);
      const w = shape.walls[i]!;
      ctx.emit('crack', { x: w.x + w.w / 2, y: w.y + w.h / 2, v: w.h > w.w }); ctx.sfx('crumble', { vol: 0.7 });
    }

    function blast(m: Mine) {
      state.mines = state.mines.filter((o) => o !== m); fuses.delete(m.id);
      ctx.emit('mine', { x: m.x, y: m.y }); ctx.sfx('explosion_small');
      for (let i = shape.bricks; i < shape.walls.length; i++) { const w = shape.walls[i]!; if (dist(m.x, m.y, clamp(m.x, w.x, w.x + w.w), clamp(m.y, w.y, w.y + w.h)) < BLAST * 0.8) breakWall(i); }
      for (const t of state.tanks) if (t.st === 'on' && !t.safe && dist(t.x, t.y, m.x, m.y) < BLAST) destroy(t, m.o, 'mine');
      for (const o of state.mines.slice()) if (o.st !== 'lit' && dist(o.x, o.y, m.x, m.y) < BLAST) { o.st = 'lit'; fuses.set(o.id, 0.12); }
    }

    function fire(t: Tank, b: Body) {
      if (t.ammo <= 0 || b.reload > 0) { if (t.ammo <= 0) ctx.sfx('ui_error', { vol: 0.25 }); return; }
      b.reload = RELOAD; b.shots++;
      // Nobody shoots from behind the new-tank protection.
      if (t.safe) { t.safe = false; b.safe = 0; }
      const big = t.item === 'big', fan = t.item === 'triple' ? [-0.2, 0, 0.2] : [0];
      let ang = t.ang;
      // A few degrees of help when somebody is plainly in the line of fire; thumbs on glass are not that exact.
      let near = 0.11;
      for (const o of state.tanks) {
        if (o === t || o.st !== 'on') continue;
        const to = Math.atan2(o.y - t.y, o.x - t.x), off = Math.abs(wrapAngle(to - t.ang)), d = dist(t.x, t.y, o.x, o.y);
        if (off < near && d < 900 && trace(walls, t.x, t.y, to, d, 0, SHELL, legs) === 1 && dist(legs[0]!.x2, legs[0]!.y2, o.x, o.y) < 4) { near = off; ang = to; }
      }
      for (const f of fan) {
        const a = ang + f, r = big ? BIG : SHELL, sp = big ? SHELL_SPEED * 0.8 : SHELL_SPEED;
        const s: Shell = { id: nextId++, o: t.id, x: t.x, y: t.y, ang: 0, big }, fl: Flight = { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, left: big ? 5 : 2, bounces: 0, away: false };
        // Leaves from the end of the barrel, unless a wall is in the way: then it starts by bouncing off that.
        const n = trace(walls, t.x, t.y, a, MUZZLE, 0, r, legs);
        if (n === 1 && dist(legs[0]!.x2, legs[0]!.y2, t.x, t.y) > MUZZLE - 2) { s.x = legs[0]!.x2; s.y = legs[0]!.y2; }
        state.shells.push(s); flights.set(s.id, fl);
      }
      ctx.emit('fire', { id: t.id, big }); ctx.sfx(big ? 'cannon' : 'shoot', { vol: 0.65, rate: ctx.rng.range(0.92, 1.08) }); ctx.buzz(t.id, 'tick');
      if (t.item === 'big') t.item = '';
      if (t.item === 'triple' && --b.triple <= 0) t.item = '';
    }

    function endShell(s: Shell) { flights.delete(s.id); state.shells = state.shells.filter((o) => o !== s); }

    function tickShells(dt: number) {
      for (const s of state.shells.slice()) {
        const f = flights.get(s.id);
        if (!f) continue;
        const r = s.big ? BIG : SHELL;
        let done = false, bounce = false;
        for (const axis of [0, 1]) {
          const px = s.x, py = s.y;
          if (axis) s.y += f.vy * dt; else s.x += f.vx * dt;
          const hit = shape.walls.findIndex((w, i) => (i < shape.bricks || !state.gone.includes(i)) && s.x > w.x - r && s.x < w.x + w.w + r && s.y > w.y - r && s.y < w.y + w.h + r);
          if (hit < 0) continue;
          if (hit >= shape.bricks) { breakWall(hit); if (!s.big) { done = true; break; } continue; }
          s.x = px; s.y = py;
          if (axis) f.vy = -f.vy; else f.vx = -f.vx;
          bounce = true;
        }
        if (bounce && !done) {
          f.bounces++;
          if (--f.left < 0) done = true;
          else { ctx.emit('ping', { s: s.id, x: Math.round(s.x), y: Math.round(s.y), a: Math.round((Math.atan(Math.abs(f.vy) / (Math.abs(f.vx) || 1)) * 180) / Math.PI), o: s.o }); ctx.sfx('ball_wall', { vol: 0.35, rate: 1.5 + (2 - f.left) * 0.2 }); }
        }
        s.ang = Math.round(Math.atan2(f.vy, f.vx) * 100) / 100;
        // Fired straight at a wall it comes back through the barrel without harm; only after leaving is it anybody's shell.
        if (!f.away) { const t = tankOf(s.o); f.away = t.st !== 'on' || dist(t.x, t.y, s.x, s.y) > TANK + r + 34; }
        if (done) { ctx.emit('fizz', { x: Math.round(s.x), y: Math.round(s.y) }); endShell(s); continue; }
        // Shells swat each other out of the air.
        const other = state.shells.find((o) => o !== s && flights.has(o.id) && o.o !== s.o && dist(o.x, o.y, s.x, s.y) < r + (o.big ? BIG : SHELL) + 3);
        if (other) {
          ctx.emit('clink', { x: Math.round(s.x), y: Math.round(s.y) }); ctx.sfx('clank', { vol: 0.5, rate: 1.7 });
          if (!other.big) endShell(other);
          if (!s.big) { endShell(s); continue; }
        }
        const m = state.mines.find((o) => o.st !== 'lit' && dist(o.x, o.y, s.x, s.y) < 26 + r);
        if (m) { m.st = 'lit'; fuses.set(m.id, 0.05); endShell(s); continue; }
        for (const t of state.tanks) {
          if (t.st !== 'on' || t.safe || dist(t.x, t.y, s.x, s.y) > TANK + r - 4 || (t.id === s.o && !(f.away && f.bounces))) continue;
          destroy(t, s.o, 'shell', f.bounces, s.id);
          if (!s.big) { endShell(s); break; }
        }
      }
    }

    function spot(): number {
      // The free cell with the most room around it, with a little luck so nobody can camp there.
      let best = reach[0]!, bs = -1;
      for (const c of reach) {
        let d = 900;
        for (const o of state.tanks) if (o.st === 'on') d = Math.min(d, dist(cellX(c), cellY(c), o.x, o.y));
        for (const m of state.mines) d = Math.min(d, dist(cellX(c), cellY(c), m.x, m.y) * 1.5);
        d += ctx.rng.range(0, 160);
        if (d > bs) { bs = d; best = c; }
      }
      return best;
    }

    function drive(t: Tank, b: Body, dt: number) {
      const pad = ctx.pad(t.id), s = stick(pad);
      if (s.m > 0) {
        const want = Math.atan2(s.y, s.x), off = wrapAngle(want - t.ang);
        t.ang = wrapAngle(Math.abs(off) > 0.5 ? t.ang + clamp(off, -TURN * dt, TURN * dt) : dampAngle(t.ang, want, 16, dt));
        // A light push only turns the tank, so it can aim round a corner without driving into it.
        const push = clamp((s.m - 0.3) / 0.6, 0, 1) * Math.max(0, Math.cos(off)) ** 1.5;
        b.v = approach(b.v, SPEED * push, (push * SPEED > b.v ? 1500 : 2400) * dt);
      } else b.v = approach(b.v, 0, 2400 * dt);
      t.x += Math.cos(t.ang) * b.v * dt; t.y += Math.sin(t.ang) * b.v * dt;
      b.reload = Math.max(0, b.reload - dt); b.mineCd = Math.max(0, b.mineCd - dt);
      if (pad.aDown) fire(t, b);
      if (pad.bDown && canMine(t.id)) {
        b.mineCd = MINE_CD;
        const m: Mine = { id: nextId++, o: t.id, x: Math.round(t.x), y: Math.round(t.y), st: 'new' };
        state.mines = [...state.mines, m]; fuses.set(m.id, 1.1);
        ctx.emit('lay', { x: m.x, y: m.y }); ctx.sfx('place');
      }
      if (t.safe && (b.safe -= dt) <= 0) t.safe = false;
      for (const n of state.notes) if (dist(n.x, n.y, t.x, t.y) < TANK + 34) {
        state.notes = state.notes.filter((o) => o !== n);
        if (n.k === 'armour') t.armour = true; else { t.item = n.k; b.triple = 3; }
        ctx.emit('take', { id: t.id, k: n.k, x: n.x, y: n.y }); ctx.sfx('peel'); ctx.sfx('powerup', { vol: 0.6 }); ctx.buzz(t.id, 'tick');
        break;
      }
    }

    function nextSheet() {
      const n = state.sheet.n + 1;
      ctx.emit('flip', { n }); ctx.sfx('page'); ctx.sfx('whoosh', { vol: 0.6 });
      state.sheet = { n, plan: order[n]! };
      shape = shapeOf(order[n]!); walls = shape.walls; reach = reachable(shape);
      state.gone = []; state.shells = []; state.mines = []; state.notes = []; flights.clear(); fuses.clear();
      place();
      for (const t of state.tanks) t.st = 'draw';
      flipping = FLIP; sheetLeft = SHEET; noteIn = 2.5;
      ctx.after(0.7, () => { ctx.sfx('pencil'); ctx.banner(n === 2 ? 'FINAL SHEET' : PLANS[order[n]!]!.title, { sub: n === 2 ? 'Every hit counts double' : undefined, color: n === 2 ? '#ffe066' : '#ffffff', sec: 1.5 }); });
    }

    function end() {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const [id, b] of bodies) {
        // Equal points: fewer wrecks first, then the better shot.
        scores[id] = b.score + clamp(0.5 - b.lost * 0.02, 0, 0.5) + clamp((b.hits / Math.max(1, b.shots)) * 0.1, 0, 0.1);
        display[id] = `${b.score} ${Math.abs(b.score) === 1 ? 'point' : 'points'}`;
        stats[id] = { hits: b.hits, falls: b.lost, owngoals: b.own, bankshots: b.banks };
      }
      ctx.sfx('stamp'); ctx.sfx('cheer_big'); ctx.hud({ timer: null });
      ctx.finish({ scores, display, stats }, { outro: 3.6, banner: 'PENCILS DOWN!' });
    }

    place(); pads(); hud();
    const legs: Leg[] = [];

    /* -------------------------------------------------------------- bots */

    const field = new Int16Array(COLS * ROWS), queue: number[] = [];
    /** Steps from every cell to `to`; drywall and mines cost extra. */
    function flood(to: number, wary: boolean) {
      field.fill(9999); field[to] = 0; queue.length = 0; queue.push(to);
      for (let i = 0; i < queue.length; i++) {
        const c = queue[i]!, d = field[c]!;
        for (let k = 0; k < 4; k++) {
          const w = shape.side[c * 4 + k]!;
          if (w === 0) continue;
          const m = c + STEP[k]!, soft = w > 0 && !state.gone.includes(shape.bricks + w - 1);
          const cost = d + 1 + (soft ? 3 : 0) + (wary && state.mines.some((o) => o.st !== 'new' && cellOf(o.x, o.y) === m) ? 9 : 0);
          if (cost < field[m]!) { field[m] = cost; queue.push(m); }
        }
      }
    }
    /** Would a shell fired at `ang` meet `o` before it meets me? */
    function lands(t: Tank, ang: number, o: Tank, lead: number, bounces: number): boolean {
      const ob = bodies.get(o.id)!, n = trace(walls, t.x, t.y, ang, 1300, bounces, SHELL, legs);
      let run = 0;
      for (let i = 0; i < n; i++) {
        const l = legs[i]!, len = dist(l.x1, l.y1, l.x2, l.y2) || 1, ux = (l.x2 - l.x1) / len, uy = (l.y2 - l.y1) / len;
        const near = (x: number, y: number) => { const k = clamp((x - l.x1) * ux + (y - l.y1) * uy, 0, len); return { k, d: dist(l.x1 + ux * k, l.y1 + uy * k, x, y) }; };
        const time = ((run + near(o.x, o.y).k) / SHELL_SPEED) * lead, hit = near(o.x + Math.cos(o.ang) * ob.v * time, o.y + Math.sin(o.ang) * ob.v * time);
        if (hit.d < TANK * 0.8) return true;
        if (i > 0 && near(t.x, t.y).d < TANK + 14) return false;
        run += len;
      }
      return false;
    }

    function plan(t: Tank, m: Brain, skill: number) {
      m.think = ctx.rng.range(0.28, 0.55) - skill * 0.14;
      // Pick someone: close, in front, or wearing the crown. Stick with a choice for a while.
      let foe: Tank | null = null, bs = -1e9;
      for (const o of state.tanks) {
        if (o === t || o.st !== 'on') continue;
        const s = -dist(t.x, t.y, o.x, o.y) / 300 + (o.id === m.foe ? 0.8 : 0) + (o.id === state.top ? 0.9 : 0) + (o.safe ? -1.5 : 0) + ctx.rng.range(0, 0.7);
        if (s > bs) { bs = s; foe = o; }
      }
      m.foe = foe?.id ?? null;
      m.shoot = null;
      if (foe && t.ammo > 0 && !foe.safe) {
        const to = Math.atan2(foe.y - t.y, foe.x - t.x), fb = bodies.get(foe.id)!, d = dist(t.x, t.y, foe.x, foe.y), lead = (d / SHELL_SPEED) * skill;
        const ahead = Math.atan2(foe.y + Math.sin(foe.ang) * fb.v * lead - t.y, foe.x + Math.cos(foe.ang) * fb.v * lead - t.x);
        let ang: number | null = null;
        if (d < 1000 && lands(t, ahead, foe, skill, 0)) ang = ahead;
        else if (d < 700 && lands(t, to, foe, 0, 0)) ang = to;
        // Good players look for the bank shot.
        else if (ctx.rng.chance(skill * 0.75)) for (let i = 0; i < 7 && ang === null; i++) { const a = ctx.rng.range(-Math.PI, Math.PI); if (lands(t, a, foe, skill, 2)) ang = a; }
        if (ang !== null) { m.shoot = ang + ctx.rng.gauss() * (0.16 - skill * 0.12) * 0.7; m.shootAt = ctx.time + ctx.rng.range(0.25, 0.6) - skill * 0.15; }
      }
      // Where to: a sticky note if it is near, otherwise towards the target, sometimes anywhere.
      const note = state.notes.find((n) => dist(n.x, n.y, t.x, t.y) < 340 + m.nerve * 420);
      if (note && !t.item) m.goal = cellOf(note.x, note.y);
      else if (foe && ctx.rng.chance(0.75)) m.goal = cellOf(foe.x, foe.y);
      else if (m.goal < 0 || cellOf(t.x, t.y) === m.goal) m.goal = ctx.rng.pick(reach);
      m.mine = canMine(t.id) && !!foe && dist(t.x, t.y, foe.x, foe.y) < 560 && ctx.rng.chance(0.015 + m.nerve * 0.035);
    }

    return {
      state,
      tick(dt) {
        if (flipping > 0) {
          flipping -= dt;
          // Tanks may already turn while they are being drawn, so nobody starts facing a wall.
          for (const t of state.tanks) { const s = stick(ctx.pad(t.id)); if (s.m > 0) t.ang = dampAngle(t.ang, Math.atan2(s.y, s.x), 8, dt); }
          if (flipping <= 0) { for (const t of state.tanks) { t.st = 'on'; t.safe = true; bodies.get(t.id)!.safe = 0.9; } ctx.sfx('count_go', { vol: 0.5 }); }
        } else {
          for (const t of state.tanks) {
            const b = bodies.get(t.id)!;
            if (t.st === 'dead') {
              if (!ctx.finished && (b.back -= dt) <= 0) {
                const c = spot();
                Object.assign(t, { x: cellX(c), y: cellY(c), ang: [0, 1, 2, 3].find((k) => shape.side[c * 4 + k]! < 0)! * Math.PI / 2, st: 'on', safe: true, armour: false, tp: t.tp + 1 });
                Object.assign(b, { v: 0, safe: SAFE, reload: 0, mineCd: Math.max(b.mineCd, 1) });
                ctx.emit('draw', { id: t.id, x: t.x, y: t.y }); ctx.sfx('pencil', { vol: 0.7 }); ctx.sfx('respawn', { vol: 0.5 });
              }
              continue;
            }
            if (!ctx.finished) drive(t, b, dt); else b.v = 0;
          }
          for (let i = 0; i < state.tanks.length; i++) for (let j = i + 1; j < state.tanks.length; j++) { const p = state.tanks[i]!, q = state.tanks[j]!; if (p.st === 'on' && q.st === 'on') separateCircles(p, TANK, q, TANK); }
          for (const t of state.tanks) if (t.st === 'on') for (let k = 0; k < 2; k++) for (const w of walls) pushCircleFromBox(t, TANK, w);
          tickShells(dt);
          for (const m of state.mines.slice()) {
            const left = (fuses.get(m.id) ?? 0) - dt;
            fuses.set(m.id, left);
            if (m.st === 'new' && left <= 0 && !state.tanks.some((t) => t.id === m.o && t.st === 'on' && dist(t.x, t.y, m.x, m.y) < TANK + 40)) { m.st = 'armed'; ctx.sfx('ui_lock', { vol: 0.4 }); } else if (m.st === 'lit' && left <= 0) blast(m);
            else if (m.st === 'armed' && state.tanks.some((t) => t.st === 'on' && !t.safe && dist(t.x, t.y, m.x, m.y) < TANK + 22)) { m.st = 'lit'; fuses.set(m.id, 0.26); ctx.sfx('alarm', { vol: 0.4, rate: 1.6 }); }
          }
          for (const t of state.tanks) { const b = bodies.get(t.id)!; if (t.st === 'on') t.ammo = clamp(MAX_SHELLS - state.shells.reduce((n, s) => n + (s.o === t.id ? 1 : 0), 0), b.triple > 0 && t.item === 'triple' ? 1 : 0, MAX_SHELLS); }
          if (!ctx.finished) {
            if ((noteIn -= dt) <= 0 && state.notes.length < 3) {
              noteIn = ctx.rng.range(4.5, 6.5) * (state.tanks.length > 5 ? 0.75 : 1);
              const free = Array.from({ length: COLS * ROWS }, (_, c) => c).filter((c) => !state.notes.some((n) => cellOf(n.x, n.y) === c) && state.mines.every((m) => cellOf(m.x, m.y) !== c) && state.tanks.every((t) => dist(t.x, t.y, cellX(c), cellY(c)) > 230));
              if (free.length) { const c = ctx.rng.pick(free), n: Note = { id: nextId++, k: ctx.rng.pick(ITEMS), x: cellX(c), y: cellY(c) }; state.notes = [...state.notes, n]; ctx.emit('note', { x: n.x, y: n.y }); ctx.sfx('peel', { vol: 0.6 }); }
            }
            sheetLeft -= dt;
            if (sheetLeft <= 0) {
              if (state.sheet.n < 2) nextSheet();
              else if (!tied() || sheetLeft < -OVERTIME) end();
              else if (!over) { over = true; ctx.banner('IT’S A TIE', { sub: 'Play on until somebody leads', color: '#ff6b5e', sec: 1.8 }); ctx.sfx('sting_suspense'); }
            }
          }
        }
        for (const o of state.shells) { o.x = Math.round(o.x * 10) / 10; o.y = Math.round(o.y * 10) / 10; }
        for (const t of state.tanks) { t.x = Math.round(t.x * 10) / 10; t.y = Math.round(t.y * 10) / 10; t.ang = Math.round(t.ang * 1000) / 1000; }
        if (ctx.finished) return;
        pads();
        const left = (2 - state.sheet.n) * (SHEET + FLIP) + sheetLeft + Math.max(0, flipping);
        ctx.hud({ timer: over ? null : Math.max(0, Math.ceil(left)), label: over ? 'Tie-break' : `Sheet ${state.sheet.n + 1}/3` });
      },
      bot(pid, pad, dt) {
        const t = tankOf(pid), m = brains.get(pid)!, skill = ctx.skill(pid);
        pad.x = pad.y = 0;
        if (t.st !== 'on' || flipping > 0) return;
        // Duck out of the way of a shell that is about to arrive.
        if (m.dodge > 0) { m.dodge -= dt; pad.x = m.dx; pad.y = m.dy; return; }
        if (m.mine) { m.mine = false; pad.tapB(); }
        for (const s of state.shells) {
          const f = flights.get(s.id);
          if (!f || (s.o === pid && !(f.away && f.bounces))) continue;
          const dx = t.x - s.x, dy = t.y - s.y, sp = Math.hypot(f.vx, f.vy), along = (dx * f.vx + dy * f.vy) / sp, side = (dx * f.vy - dy * f.vx) / sp;
          if (along > 40 && along < 330 && Math.abs(side) < TANK + 12 && ctx.rng.chance((0.02 + skill * 0.12))) { const q = side > 0 ? 1 : -1; m.dx = (f.vy / sp) * q; m.dy = (-f.vx / sp) * q; m.dodge = 0.3; return; }
        }
        if ((m.think -= dt) <= 0) {
          plan(t, m, skill);
          if (dist(t.x, t.y, m.lx, m.ly) < 14 && m.shoot === null) { if (++m.stuck > 2) { m.goal = ctx.rng.pick(reach); m.stuck = 0; m.dodge = 0.35; const a = ctx.rng.range(-3, 3); m.dx = Math.cos(a); m.dy = Math.sin(a); } } else m.stuck = 0;
          m.lx = t.x; m.ly = t.y;
        }
        if (m.shoot !== null) {
          pad.x = Math.cos(m.shoot) * 0.36; pad.y = Math.sin(m.shoot) * 0.36;
          if (ctx.time > m.shootAt && Math.abs(wrapAngle(m.shoot - t.ang)) < 0.05) { pad.tapA(); m.shoot = ctx.rng.chance(0.35 + skill * 0.2) && t.ammo > 1 ? m.shoot + ctx.rng.gauss() * 0.05 : null; m.shootAt = ctx.time + 0.3; }
          return;
        }
        const here = cellOf(t.x, t.y);
        if (m.goal < 0 || here === m.goal) { m.goal = ctx.rng.pick(reach); return; }
        flood(m.goal, skill > 0.35);
        let k = -1, best = 1e9;
        for (let i = 0; i < 4; i++) { const w = shape.side[here * 4 + i]!; if (w === 0) continue; const soft = w > 0 && !state.gone.includes(shape.bricks + w - 1), c = field[here + STEP[i]!]! + (soft ? 3 : 0); if (c < best) { best = c; k = i; } }
        if (k < 0) return;
        const next = here + STEP[k]!, w = shape.side[here * 4 + k]!, soft = w > 0 && !state.gone.includes(shape.bricks + w - 1);
        const ax = soft ? cellX(here) : cellX(next), ay = soft ? cellY(here) : cellY(next), a = Math.atan2(ay - t.y, ax - t.x);
        if (soft && dist(t.x, t.y, ax, ay) < 30) { const q = (k * Math.PI) / 2; pad.x = Math.cos(q) * 0.36; pad.y = Math.sin(q) * 0.36; if (Math.abs(wrapAngle(q - t.ang)) < 0.12 && t.ammo > 0 && ctx.rng.chance(0.06)) pad.tapA(); return; }
        const wob = Math.sin(ctx.time * 2.3 + m.nerve * 9) * (1 - skill) * 0.25;
        pad.x = Math.cos(a + wob); pad.y = Math.sin(a + wob);
      },
      timeout: () => ({ scores: Object.fromEntries([...bodies].map(([id, b]) => [id, b.score])) }),
    };
  },
});

/** Cell offsets for right, down, left, up. */
const STEP = [1, COLS, -1, -COLS];
