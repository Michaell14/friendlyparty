import { approach, clamp, clamp01 } from '@/shared/math';
import { defineLogic, type BotPad, type ControllerSpec, type Pid } from '@/shared/types';
import { CHUNK, CM, PAGE, placeX, placeY, PRIZES, SLOTS, W, way, wrap, writeChunk, type Doodle } from './level';

export const LENGTH = 60, RUSH = 40, GRAVITY = 2700;
const JUMP = 1225, RUN = 640, SLAM_V = 1750, SLAM_CD = 2.6, HOLD = 1.5, DRAW = 0.7, HALF = 24, TALL = 120, VIEW = 1080, LIVES = 3, INK_CD = 2.4, BLOT = 10;
/** Centimetres: for a gold star, for being rubbed out, and what an ink blot steals with a drop. */
export const STAR = 25, RUB = 25, STEAL = 10;
/** Where the leader's highest point sits on the screen, and where nobody gets past. */
const FRONT = 430, CEILING = 285;

/** up = bouncing along, stun = no steering, gone = rubbed out, draw = being drawn again, out = an ink blot at the top for a while */
export type ClimberSt = 'up' | 'slam' | 'stun' | 'ride' | 'gone' | 'draw' | 'out';
export interface Climber { id: Pid; x: number; y: number; f: 1 | -1; st: ClimberSt; tp: number; lives: number; star: boolean; safe: boolean }
type Slot = `p${number}`;
export type State = {
  players: Climber[];
  /** y = top of the screen in the world, y2 = the line below which everything is rubbed out */
  page: { y: number; y2: number };
  planes: { id: number; x: number; y: number; dir: 1 | -1 }[];
  drops: { id: number; x: number; y: number; by: Pid }[];
  /** The teacher's pen: a row about to be struck out. */
  pen: { y: number; at: number } | null;
  /** An equals sign, up for grabs: it makes you level with whoever leads. */
  equal: { id: number; x: number; y: number } | null;
  /** Who wears the crown just now. */
  lead: Pid | null;
  /** Who came over the top of each page, first come first, as far as there are prizes for it. */
  over: Pid[][];
} & Record<Slot, Doodle[]>;

interface Body { vx: number; vy: number; t: number; cd: number; best: number; /** centimetres that were not climbed */ extra: number; page: number; stars: number; star: number; safe: number; falls: number; heads: number; ink: number; dir: 1 | -1 }
interface Aim { x: number; until: number; slam: boolean; /** has seen what is in the way */ awake: boolean }

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx;
    let ids = 0; const id = () => ++ids;
    const state = {
      players: ctx.ids.map((pid, i) => ({ id: pid, x: ((i + 0.5) / ctx.ids.length) * (W - 200) + 100, y: 0, f: i % 2 ? -1 : 1, st: 'up', tp: 0, lives: LIVES, star: false, safe: false })),
      page: { y: -930, y2: 900 }, planes: [], drops: [], pen: null, equal: null, lead: null, over: [],
    } as unknown as State;
    for (let i = 0; i < SLOTS; i++) state[`p${i}`] = writeChunk(rng, i, id);
    const { players, page, planes, drops } = state, gone = new Set<number>(), cracks = new Map<number, number>();
    const bodies = new Map<Pid, Body>(ctx.ids.map((pid) => [pid, { vx: 0, vy: -JUMP * rng.range(0.85, 1), t: 0, cd: 0, best: 0, extra: 0, page: 0, stars: 0, star: 0, safe: 0, falls: 0, heads: 0, ink: 1, dir: 1 }]));
    let written = SLOTS, ended = false, nextPlane = 9, planeId = 0, dropId = 0, lead = 0, equalAt = 0;

    const pads = (label: string): ControllerSpec[] => [false, true].map((disabled) => ({ kind: 'pad', stick: 'x', buttons: [{ id: 'a', label, disabled }] }));
    const SLAM = pads('SLAM'), INK = pads('INK').map((p) => ({ ...p, title: 'You are an ink blot' }) as ControllerSpec);
    const show = (p: Climber) => { const b = bodies.get(p.id)!; ctx.control(p.id, p.st === 'out' ? INK[b.ink > 0 ? 1 : 0]! : SLAM[b.cd > 0 ? 1 : 0]!); };
    ctx.control('all', SLAM[0]!);
    /** Height, plus and minus everything the teacher wrote next to it. */
    const cm = (pid: Pid) => Math.max(0, Math.round(bodies.get(pid)!.best / CM) + bodies.get(pid)!.extra);
    const hud = () => ctx.hud({ timer: Math.max(0, LENGTH - ctx.time), scores: Object.fromEntries(ctx.ids.map((pid) => [pid, cm(pid)])) });

    const each = (f: (d: Doodle, slot: Slot) => void) => { for (let i = 0; i < SLOTS; i++) for (const d of state[`p${i}`]!) f(d, `p${i}`); };
    /** Takes a doodle off the page. The slot gets a new array, so only that part is sent again. */
    function wipe(d: Doodle, slot: Slot) { gone.add(d[0]); state[slot] = state[slot]!.filter((q) => q !== d); }
    const alive = (p: Climber) => p.st !== 'gone' && p.st !== 'out' && p.st !== 'draw';
    /** The further down the screen, the better the springs in your shoes. */
    const help = (p: Climber) => 1 + 0.28 * clamp01((p.y - page.y - 580) / 340);

    function bounce(p: Climber, b: Body, k: number, what: string) {
      b.vy = -JUMP * k * help(p) * (b.star > 0 ? 1.14 : 1); if (p.st === 'slam' || p.st === 'stun') p.st = 'up';
      ctx.emit('bounce', { id: p.id, x: p.x, y: p.y, what });
    }
    function knock(p: Climber, down: number, text: string) {
      const b = bodies.get(p.id)!; if (!alive(p) || p.safe) return;
      p.st = 'stun'; b.t = 0; b.vy = down; b.safe = 1.2; ctx.buzz(p.id, 'hit'); ctx.emit('knock', { id: p.id, x: p.x, y: p.y, text });
    }

    function land(p: Climber, b: Body, d: Doodle, slot: Slot, x: number) {
      const slam = p.st === 'slam', kind = d[1], pan = (p.x - W / 2) / W;
      if (kind === 'spring') { bounce(p, b, slam ? 1.62 : 1.5, 'spring'); ctx.sfx('spring', { pan, vol: 0.7 }); ctx.emit('spring', { d: d[0] }); } else if (kind === 'monster') { wipe(d, slot); bounce(p, b, slam ? 1.45 : 1.32, 'monster'); ctx.emit('squish', { x, y: d[3] }); ctx.sfx('squash', { pan }); ctx.sfx('monster', { rate: 1.7, vol: 0.4 }); ctx.buzz(p.id, 'tick'); } else {
        bounce(p, b, slam ? 1.27 : 1, 'line'); ctx.sfx(slam ? 'spring' : 'bounce', { vol: slam ? 0.7 : 0.22, rate: 0.9 + (p.y % 7) * 0.04, pan });
        if (slam && d[4] < W) { wipe(d, slot); ctx.emit('snap', { x, y: d[3], w: d[4], kind }); ctx.sfx('wood', { pan }); } else if (kind === 'graphite' && !cracks.has(d[0])) { cracks.set(d[0], ctx.time + 0.3); ctx.emit('crack', { d: d[0] }); ctx.sfx('crumble', { vol: 0.4, pan }); }
      }
      if (!slam) return;
      ctx.emit('thump', { id: p.id, x: p.x, y: p.y }); ctx.buzz(p.id, 'tick');
      for (const q of players) if (q !== p && alive(q) && q.y - p.y > 20 && q.y - p.y < 190 && Math.abs(way(p.x, q.x)) < 95) { knock(q, 560, 'OW'); b.heads++; }
    }

    function rub(p: Climber, b: Body) {
      p.lives--; b.falls++; b.t = 0; b.star = 0; const lost = Math.min(RUB, cm(p.id)); b.extra -= lost; p.star = false; ctx.buzz(p.id, 'lose');
      ctx.emit('erased', { id: p.id, x: p.x, y: page.y2, last: !p.lives, n: lost }); ctx.sfx('eraser'); ctx.sfx(p.lives ? 'aww' : 'ooh', { vol: 0.6 });
      if (p.lives) { p.st = 'gone'; return; }
      p.st = 'out'; p.tp++; b.ink = 1.5; p.y = page.y + 170; show(p);
    }

    function climb(p: Climber, dt: number) {
      const b = bodies.get(p.id)!, pad = ctx.pad(p.id), sx = Math.abs(pad.x) < 0.15 ? 0 : clamp(pad.x, -1, 1), cd = b.cd;
      b.t += dt; b.cd = Math.max(0, b.cd - dt); if (cd > 0 && !b.cd && alive(p)) show(p);
      b.safe = Math.max(0, b.safe - dt); p.safe = b.safe > 0.2; if (b.star > 0 && (b.star -= dt) <= 0) p.star = false;
      if (p.st === 'out') { // an ink blot has no legs but plenty of opinions
        if (b.t > BLOT && !ended) { p.st = 'gone'; p.lives = LIVES; b.t = HOLD; p.tp++; ctx.emit('dried', { id: p.id, x: p.x, y: p.y }); ctx.sfx('peel'); show(p); return; }
        b.vx = approach(b.vx, sx * 560, 2400 * dt); p.x = clamp(p.x + b.vx * dt, 100, W - 100); p.y = page.y + 165; if (sx) p.f = sx < 0 ? -1 : 1;
        const k = b.ink; b.ink = Math.max(0, b.ink - dt); if (k > 0 && !b.ink) show(p);
        if (pad.aDown && !b.ink && !ended) { b.ink = INK_CD; drops.push({ id: ++dropId, x: p.x, y: p.y + 30, by: p.id }); ctx.emit('drip', { id: p.id }); ctx.sfx('slurp', { rate: 1.4, vol: 0.5 }); show(p); }
        return;
      }
      if (p.st === 'gone') { if (b.t > HOLD && !ended) { p.st = 'draw'; b.t = 0; p.tp++; let x = p.x, top = 1e9; each((d) => { const gap = page.y2 - 330 - placeY(d, ctx.time), at = placeX(d, ctx.time); if ((d[1] !== 'line' && d[1] !== 'ruler') || gap < 0) return; const cost = gap + (players.some((q) => q.st === 'draw' && q !== p && Math.abs(way(q.x, at)) < 300) ? 900 : 0); if (cost < top) { top = cost; x = at; } }); p.x = wrap(x + rng.range(-60, 60)); ctx.emit('redraw', { id: p.id }); ctx.sfx('pencil', { vol: 0.8 }); } else return; }
      if (p.st === 'draw') { p.y = page.y2 - 60; if (b.t > DRAW) { p.st = 'up'; b.vx = 0; b.vy = -JUMP * 1.65; b.safe = 2.2; ctx.sfx('boing', { rate: 1.2 }); ctx.emit('bounce', { id: p.id, x: p.x, y: p.y, what: 'spring' }); } return; }

      if (p.st === 'ride') {
        b.vx = approach(b.vx, b.dir * 210 + sx * 330, 1800 * dt); move(p, b.vx * dt); p.y -= 640 * dt; p.f = b.dir;
        if (b.t > 2.2 || (b.t > 0.5 && p.y < lead + 60) || p.y < page.y + CEILING + 10 || pad.aDown) { p.st = 'up'; b.vy = -JUMP * 0.95; b.safe = 0.5; ctx.emit('hop', { id: p.id, x: p.x, y: p.y, dir: b.dir }); ctx.sfx('flap'); }
        reach(p, b); return;
      }
      if (p.st === 'stun' && b.t > 0.55) p.st = 'up';
      const grip = p.st === 'stun' ? 0 : p.st === 'slam' ? 0.35 : 1;
      if (grip) b.vx = approach(b.vx, sx * RUN * (p.st === 'slam' ? 0.5 : 1), 4200 * grip * dt); if (sx && grip) p.f = sx < 0 ? -1 : 1;
      if (pad.aDown && p.st === 'up' && !b.cd && b.t > 0) { p.st = 'slam'; b.cd = SLAM_CD; b.vy = SLAM_V; show(p); ctx.emit('slam', { id: p.id }); ctx.sfx('dive', { vol: 0.5, rate: 1.2 }); }
      const y0 = p.y; b.vy = Math.min(p.st === 'slam' ? SLAM_V : 1350, b.vy + GRAVITY * dt); p.y += b.vy * dt; move(p, b.vx * dt);
      if (p.y < page.y + CEILING && b.vy < 0) { p.y = page.y + CEILING; b.vy *= 0.6; }

      let done = false;
      if (b.vy > 0) {
        // Heads are platforms too.
        for (const q of players) { const top = q.y - TALL * 0.8; if (q === p || !alive(q) || q.safe || q.st === 'ride' || y0 > top + 8 || p.y < top || Math.abs(way(p.x, q.x)) > 52) continue; const o = bodies.get(q.id)!; if (o.vy < -500 && p.st !== 'slam') continue; b.heads++; if (p.st === 'slam') knock(q, 620, 'OW'); else { o.vy = Math.max(o.vy, 330); ctx.buzz(q.id, 'tick'); } p.y = top; bounce(p, b, 1.12, 'head'); ctx.emit('head', { id: q.id, x: q.x, y: top }); ctx.sfx('boing', { vol: 0.6 }); done = true; break; }
        if (!done) for (const l of planes) if (y0 <= l.y + 14 && p.y >= l.y - 14 && Math.abs(way(p.x, l.x)) < 92) { planes.splice(planes.indexOf(l), 1); p.st = 'ride'; b.t = 0; b.dir = l.dir; b.vx = l.dir * 300; ctx.emit('board', { id: p.id, x: p.x, y: p.y }); ctx.sfx('whoosh_big'); ctx.buzz(p.id, 'win'); return; }
      }
      if (!done) each((d, slot) => {
        if (done || gone.has(d[0])) return; const x = placeX(d, ctx.time), y = placeY(d, ctx.time), dx = Math.abs(way(p.x, x)), kind = d[1];
        if (kind === 'star') { if (dx < 70 && Math.abs(p.y - 50 - y) < 78) { wipe(d, slot); b.star = 4; b.stars++; b.extra += STAR; p.star = true; b.vy = Math.min(b.vy, -JUMP * 1.25); if (p.st !== 'stun') p.st = 'up'; ctx.emit('star', { id: p.id, x, y }); ctx.sfx('powerup'); ctx.buzz(p.id, 'win'); } return; }
        if (kind === 'cross') { if (dx < 62 && Math.abs(p.y - 50 - y) < 84 && p.st !== 'stun' && !p.safe) { wipe(d, slot); knock(p, 380, 'WRONG'); b.vx = -Math.sign(way(p.x, x) || 1) * 420; ctx.sfx('wrong', { vol: 0.7 }); } return; }
        if (dx > d[4] / 2 + HALF) return;
        const top = kind === 'spring' ? y - 44 : kind === 'monster' ? y - 40 : y;
        if (b.vy > 0 && y0 <= top + 6 && p.y >= top) { p.y = top; land(p, b, d, slot, x); done = true; } else if (kind === 'monster' && b.vy < 0 && p.st === 'up' && !p.safe && p.y > y && p.y - TALL * 0.7 < y + 30 && dx < 58) { knock(p, 300, 'CHOMP'); ctx.sfx('eat', { rate: 0.8 }); }
      });
      reach(p, b);
      if (p.y > page.y2 + 34 && !ended) { if (p.safe) { p.y = page.y2 + 30; b.vy = -JUMP * 1.2; } else rub(p, b); }
    }
    /** A new personal best, and perhaps the first look at a fresh page. */
    function reach(p: Climber, b: Body) {
      b.best = Math.max(b.best, -p.y);
      const n = Math.floor(b.best / PAGE); if (n <= b.page || ended) return;
      b.page = n; while (state.over.length <= n) state.over.push([]);
      const here = state.over[n]!, place = here.length, bonus = PRIZES[place] ?? 0; b.extra += bonus;
      if (!bonus) return;
      here.push(p.id);
      ctx.emit('over', { id: p.id, n, place, bonus, x: p.x, y: -n * PAGE }); ctx.buzz(p.id, 'win');
      if (place) ctx.sfx('coin', { vol: 0.6 }); else { ctx.sfx('page'); ctx.sfx('fanfare_small', { vol: 0.7 }); }
    }
    /** Both sides of an equals sign have the same value. That is maths, nobody can argue with it. */
    function equalise(p: Climber, b: Body) {
      const others = players.filter((q) => q !== p), top = others.reduce((m, q) => (cm(q.id) > cm(m.id) ? q : m), others[0]!), x0 = p.x, y0 = p.y; state.equal = null;
      if (cm(p.id) >= cm(top.id)) { b.extra += STEAL; ctx.emit('equal', { id: p.id, to: null, x0, y0, x: p.x, y: p.y }); ctx.sfx('correct'); return; } // the leader was greedy
      const next = players.filter((q) => q !== p && alive(q)).sort((q, o) => q.y - o.y)[0];
      if (next && next.y < p.y) { p.x = wrap(next.x + (rng.chance(0.5) ? 170 : -170)); p.y = Math.max(next.y, page.y + CEILING + 60); p.tp++; }
      p.st = 'up'; b.vy = -JUMP; b.vx = 0; b.safe = 1.6; reach(p, b); b.extra += Math.max(0, cm(top.id) - cm(p.id));
      ctx.emit('equal', { id: p.id, to: top.id, x0, y0, x: p.x, y: p.y }); ctx.sfx('magic'); ctx.sfx('correct'); ctx.sfx('ooh', { vol: 0.7 }); ctx.buzz(p.id, 'win'); ctx.buzz(top.id, 'tick');
    }
    /** Off one side, on at the other. `tp` tells the screens not to slide back across the page. */
    function move(p: Climber, dx: number) { p.x += dx; if (p.x < 0 || p.x >= W) { p.x = wrap(p.x); p.tp++; } }

    /* ------------------------------------------------------------- the page */

    function scroll(dt: number) {
      const up = players.filter(alive), t = ctx.time;
      if (up.length) {
        lead = Math.min(...up.map((p) => p.y)); const pack = up.reduce((n, p) => n + p.y, 0) / up.length;
        // The page waits a little for the crowd, but whoever leads is always in the picture.
        const want = Math.max(lead * 0.6 + pack * 0.4 - FRONT - 56, t < 8 ? -930 - Math.max(0, t - 2) * 190 : -1e9); // nobody loses the start line to one lucky spring
        if (want < page.y) page.y = Math.max(want, page.y - Math.min(760, (page.y - want) * 5) * dt);
      } else page.y -= 40 * dt;
      const speed = t < 3 ? 0 : 55 + clamp01((t - 3) / 40) * 135 + (t > RUSH ? 30 : 0);
      page.y2 = Math.min(page.y2 - speed * dt, Math.max(page.y + VIEW - 66, page.y2 - 600 * dt)); // never far below the screen, never faster than a good climber
      while (page.y < -(written - 1.6) * CHUNK) { state[`p${written % SLOTS}`] = writeChunk(rng, written, id); written++; }
      for (const [d, at] of cracks) if (t > at) { cracks.delete(d); each((q, slot) => { if (q[0] === d) { wipe(q, slot); ctx.emit('snap', { x: q[2], y: q[3], w: q[4], kind: 'graphite' }); } }); }
    }

    function extras(dt: number) {
      const t = ctx.time;
      if (t > nextPlane && !ended) { // paper planes fly low on purpose
        nextPlane = t + rng.range(6.5, 9.5); const dir = rng.sign(); planes.push({ id: ++planeId, x: dir > 0 ? -90 : W + 90, y: page.y + rng.range(720, 850), dir }); ctx.emit('plane', { dir }); ctx.sfx('whoosh', { vol: 0.5, pan: -dir * 0.7 });
      }
      for (const l of planes) { l.x += l.dir * 300 * dt; l.y += (Math.sin(t * 2.2) * 26 - 46) * dt; }
      for (let i = planes.length; i--;) if (planes[i]!.x < -140 || planes[i]!.x > W + 140) planes.splice(i, 1);
      for (let i = drops.length; i--;) {
        const d = drops[i]!; d.y += 840 * dt; const hit = players.find((p) => alive(p) && !p.safe && Math.abs(way(p.x, d.x)) < 80 && p.y > d.y - 10 && p.y - TALL < d.y);
        if (hit) { knock(hit, 420, ''); const loot = Math.min(STEAL, cm(hit.id)); bodies.get(hit.id)!.extra -= loot; bodies.get(d.by)!.extra += loot; bodies.get(d.by)!.heads++; ctx.buzz(d.by, 'win'); ctx.emit('loot', { from: hit.id, to: d.by, n: loot, x: d.x, y: d.y }); ctx.sfx('splat'); ctx.emit('splat', { x: d.x, y: d.y }); drops.splice(i, 1); } else if (d.y > page.y + VIEW + 40) drops.splice(i, 1);
      }
      const eq = state.equal;
      if (eq) {
        // It keeps its place on the screen, low down, where whoever needs it is.
        const age = t - equalAt; eq.x = wrap(eq.x + Math.cos(t * 0.9 + eq.id * 2) * 190 * dt); eq.y = page.y + 830 + Math.sin(t * 2.4) * 30;
        const p = age > 0.5 && !ended ? players.find((q) => alive(q) && q.st !== 'stun' && Math.abs(way(q.x, eq.x)) < 92 && Math.abs(q.y - 60 - eq.y) < 104) : undefined;
        if (p) equalise(p, bodies.get(p.id)!); else if (age > 8) { state.equal = null; ctx.emit('unequal', { x: eq.x, y: eq.y }); }
      }
      if (state.pen && t > state.pen.at) {
        const y = state.pen.y; state.pen = null; ctx.emit('strike', { y }); ctx.sfx('swing', { rate: 0.8 }); ctx.sfx('wrong', { vol: 0.5, rate: 0.8 });
        each((d, slot) => { if (d[1] !== 'star' && Math.abs(d[3] - y) < 70) { wipe(d, slot); ctx.emit('snap', { x: placeX(d, t), y: d[3], w: d[4], kind: d[1] }); } });
        for (const p of players) if (alive(p) && Math.abs(p.y - 50 - y) < 74) knock(p, 480, 'CROSSED OUT');
      }
    }
    const strike = () => { if (ended) return; state.pen = { y: Math.round(page.y + rng.range(240, 520)), at: ctx.time + 1.5 }; ctx.emit('pen', {}); ctx.sfx('alarm', { vol: 0.35, rate: 1.4 }); };
    const sign = (n: number) => { if (ended) return; state.equal = { id: n, x: rng.range(400, W - 400), y: page.y + 830 }; equalAt = ctx.time; ctx.emit('sign', {}); ctx.sfx('sparkle'); };
    ctx.after(10.6, () => ctx.emit('memo', { text: 'Grab the equals sign', sub: 'It makes you level with the leader.' })); ctx.after(12.2, () => sign(1));
    if (ctx.ids.length > 6) ctx.after(32, () => sign(2));
    ctx.after(25, () => { ctx.emit('memo', { text: 'The teacher woke up', sub: 'Mind the red pen.', red: true }); ctx.sfx('gasp'); });
    for (const t of [26.5, 34, 41.5, 46, 50.5, 55]) ctx.after(t, strike);
    ctx.after(RUSH, () => { ctx.emit('memo', { text: 'Pencils down in 20', sub: 'The eraser is in a hurry.' }); ctx.sfx('time_low'); });

    function end() {
      if (ended) return; ended = true;
      const order = ctx.ids.slice().sort((p, q) => cm(q) - cm(p)), gap = cm(order[0]!) - cm(order[1]!), scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const pid of ctx.ids) { const b = bodies.get(pid)!; scores[pid] = cm(pid) + clamp01(b.best / 40000); display[pid] = `${cm(pid)} cm`; stats[pid] = { falls: b.falls, hits: b.heads, coins: b.stars }; }
      ctx.emit('graph', { best: Object.fromEntries(ctx.ids.map((pid) => [pid, cm(pid)])), stars: Object.fromEntries(ctx.ids.map((pid) => [pid, bodies.get(pid)!.stars])) });
      ctx.finish({ scores, display, stats }, { outro: 5, banner: gap > 40 ? 'PENCILS DOWN' : gap ? `MARGIN OF ERROR: ${gap} CM` : 'MARGIN OF ERROR: NOTHING' }); ctx.sfx('bell'); ctx.sfx('cheer_big', { vol: 0.8 });
    }

    /* ---------------------------------------------------------------- bots */

    const aims = new Map<Pid, Aim>();
    function choose(p: Climber, b: Body): Aim {
      const sk = ctx.skill(p.id), t = ctx.time; let best = p.x, top = -1e9, slam = false;
      const rate = (x: number, y: number, bonus: number, w: number) => {
        const dy = y - p.y, disc = b.vy * b.vy + 2 * GRAVITY * dy; if (disc < 0) return;
        const air = (-b.vy + Math.sqrt(disc)) / GRAVITY; if (air < 0.03) return;
        const dx = Math.max(0, Math.abs(way(p.x, x)) - w * 0.4); if (dx > air * RUN * (0.7 + sk * 0.2)) return;
        const s = -y + bonus - dx * 0.25 + rng.range(-250, 250) * (1.02 - sk) - (state.pen && Math.abs(y - state.pen.y) < 100 ? 260 * sk : 0); if (s > top) { top = s; best = x; }
      };
      each((d) => { const x = placeX(d, t + 0.25), y = placeY(d, t); if (y > page.y2 - 40) return; const k = d[1]; if (k === 'cross') return; if (k === 'star') rate(x, y + 60, 330, 60); else rate(x, y, k === 'spring' ? 230 : k === 'monster' ? 90 : k === 'graphite' ? -40 : 0, d[4]); });
      const eq = state.equal; if (eq && ctx.ids.some((q) => cm(q) > cm(p.id) + 15)) rate(eq.x, eq.y + 50, 760, 120);
      for (const l of planes) rate(l.x + l.dir * 150, l.y, 420, 90);
      if (!b.cd && b.vy > -200 && b.vy < 500 && top > -1e8 && Math.abs(way(p.x, best)) < 60 && rng.chance(0.12 + sk * 0.1)) slam = true;
      return { x: wrap(best + rng.range(-110, 110) * (1.05 - sk)), until: t + rng.range(0.1, 0.22) + (1 - sk) * 0.24, slam, awake: rng.chance(0.25 + sk * 0.75) };
    }
    function bot(pid: Pid, pad: BotPad) {
      const p = players.find((q) => q.id === pid)!, b = bodies.get(pid)!, sk = ctx.skill(pid); let a = aims.get(pid); pad.a = false;
      if (p.st === 'out') {
        if (!a || a.until < ctx.time) { const prey = players.filter(alive); a = { x: prey.length ? rng.pick(prey).x : rng.range(0, W), until: ctx.time + rng.range(0.7, 1.4), slam: rng.chance(0.75), awake: true }; aims.set(pid, a); }
        const d = way(p.x, a.x); pad.x = Math.abs(d) < 30 ? 0 : clamp(d / 160, -1, 1); pad.a = a.slam && Math.abs(d) < 70 && b.ink <= 0; return;
      }
      if (!a || a.until < ctx.time || p.st === 'stun') aims.set(pid, (a = choose(p, b)));
      let d = way(p.x, a.x);
      if (a.awake) each((q) => {
        if (q[1] !== 'cross' && q[1] !== 'monster') return;
        const dx = way(p.x, placeX(q, ctx.time)), up = p.y - 60 - q[3];
        if (Math.abs(dx) < 105 && (b.vy < 0 ? up > -20 && up < 300 : q[1] === 'cross' && up < 20 && up > -300)) d = dx > 0 ? -260 : 260;
      });
      pad.x = Math.abs(d) < 18 ? 0 : clamp(d / (90 + (1 - sk) * 70), -1, 1); pad.a = a.slam && p.st === 'up'; if (pad.a) a.slam = false;
    }

    hud();
    return {
      state,
      tick(dt) {
        for (const p of players) climb(p, dt);
        if (!ended) scroll(dt);
        extras(dt);
        if (ended) return;
        if (state.lead === null || ctx.ids.some((q) => cm(q) > cm(state.lead!) + 6)) state.lead = ctx.ids.reduce((m, q) => (cm(q) > cm(m) ? q : m));
        hud(); if (ctx.time >= LENGTH) end();
      },
      bot,
      timeout: () => { end(); return { scores: Object.fromEntries(ctx.ids.map((pid) => [pid, cm(pid)])) }; },
    };
  },
});
