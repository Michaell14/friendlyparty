import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { approach, clamp, damp, dampAngle, stick, TAU, wrapAngle } from '@/shared/math';

/** Half width and half depth of the canvas inside the ropes. */
export const ring = (n: number) => { const k = [0.8, 0.86, 0.92, 0.96][n - 4] ?? 1; return { x: 6.5 * k, z: 4.1 * k }; };
interface Mark { x: number; z: number }
/**
 * Marks for the last picture when k of n people win: the winners in front, from left to right (from five on in two rows, everybody in the gap between two others),
 * the referee between the middle two or at the left end, where he comes from, and the others further back on both sides, nearest places first.
 */
export function marks(k: number, n: number): { win: Mark[]; rest: Mark[]; ref: Mark; /** the referee has a winner on either side */ between: boolean } {
  const rows = k > 4, side = ring(n).x - 0.6, gap = [0, 0, 4.3, 2.55, 2.25][k] ?? 2.3, between = !rows && k % 2 === 0;
  const win = Array.from({ length: k }, (_, i) => {
    if (!rows) return { x: (i - (k - 1) / 2) * gap, z: 0.9 };
    const back = (i + k) % 2 === 0, cols = back ? k >> 1 : (k + 1) >> 1;
    return { x: ((i >> 1) - (cols - 1) / 2) * gap + (k % 2 ? 0 : back ? -gap / 4 : gap / 4), z: back ? -1.7 : 2 };
  });
  const first = Math.min(...win.map((q) => q.x)), last = Math.max(...win.map((q) => q.x)), ref = between ? { x: 0, z: k === 2 ? 0.35 : -0.75 } : { x: Math.max(-side, first - 1.95), z: 0.35 };
  const edge = [last, between ? -first : -ref.x - 0.3];
  return { win, ref, between, rest: Array.from({ length: n - k }, (_, i) => { const j = i >> 1, s = i % 2; return { x: (s ? -1 : 1) * Math.min(side, edge[s]! + 1.95 + j * 0.95), z: j % 2 ? -0.35 : -1.65 }; }) };
}
/** Seconds from the first twitch to the fist on the nose. The referee is slower and easier to read. */
const WIND = 0.7;
export const REF_WIND = 0.95;
/** How far off a FLY may be, and what it is worth. */
const PERFECT = 0.08, GOOD = 0.16, LATE = 0.3;
export const LIGHT_R = 2.15;
/** The programme: a chair for whoever is last, a spotlight that counts double, then the hammer. */
const CHAIR_AT = 21, CHAIR_FALL = 1.3, LIGHT_AT = 37, HAMMER_AT = 56;
/** Seconds between two people on the hammer's way round. */
const BEAT = 0.52, WALK = 5.3, REACH = 3.9, CONTACT = 1.5, BODY = 0.8, LONELY = 6, PRESS_SLACK = 0.17;
/** Lower than the real one: people who sail across a ring should hang there for a moment, but not under the score plates. */
const GRAVITY = 18;

export type Act = 'up' | 'wind' | 'hang' | 'pose' | 'sore' | 'whiff' | 'fly' | 'down' | 'flop';
export interface Fighter { id: Pid; x: number; y: number; z: number; yaw: number; st: Act; /** double hits left with the chair */ chair: number }
/** A punch on its way: the ring closes until `at` (game time). `by` may be the referee or the hammer. */
export interface Hit { id: number; by: Pid | 'ref' | 'hammer'; on: Pid; from: number; at: number; /** these two just did this */ again: boolean }
export interface State {
  men: Fighter[];
  hits: Hit[];
  ref: { x: number; z: number; yaw: number; st: 'walk' | 'wind' | 'pose' | 'sore' };
  chair: { on: 0 | 1 | 2; x: number; z: number };
  light: { on: boolean; x: number; z: number };
  /** The finale: who holds the hammer, and the stretch of game time in which it goes round from angle `a`. */
  hammer: { by: Pid; a: number; from: number; to: number } | null;
}

interface Mind {
  vx: number; vz: number; vy: number; left: number; score: number; last: Pid | null; aloneSince: number; spared: number; gx: number; gz: number;
  stunts: number; perfect: number; flops: number; sore: number;
  /** place in a row of people going down together: 1 was really hit, 2 joined in ... */ link: number;
  // bots
  think: number; mate: Pid | null; plan: number; planFor: number; tx: number; tz: number; /** stands somewhere with open arms until then */ wait: number; /** goes down with somebody at this time */ join: number;
}

const PAD: ControllerSpec = { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'PUNCH', color: '#ff5a4d' }, { id: 'b', label: 'FLY', color: '#35b7ff' }] };
const FLY_ONLY: ControllerSpec = { kind: 'pad', note: 'Here comes the hammer: FLY', stick: true, buttons: [{ id: 'a', label: 'PUNCH', color: '#ff5a4d', disabled: true }, { id: 'b', label: 'FLY', color: '#35b7ff' }] };
const SWING: ControllerSpec = { kind: 'pad', note: 'You have the hammer: PUNCH', stick: true, buttons: [{ id: 'a', label: 'PUNCH', color: '#ff5a4d' }, { id: 'b', label: 'FLY', color: '#35b7ff', disabled: true }] };
const r2 = (v: number) => Math.round(v * 100) / 100;

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.players.length, R = ring(n), { rng } = ctx, /** what whoever is last gets for everybody who plays along: back in the race, not carried to the belt */ HAMMER_PAY = n > 6 ? 2 : 3, /** and on top, if really nobody refused to fly */ SWEEP = n > 6 ? 5 : 3;
    const place = (i: number, of: number, k = 0.66) => { const a = (i / of) * TAU + Math.PI / 2 + Math.PI / of; return { x: Math.cos(a) * R.x * k, z: Math.sin(a) * R.z * k }; };
    const state: State = {
      men: ctx.players.map((p, i) => { const q = place(i, n); return { id: p.id, x: r2(q.x), y: 0, z: r2(q.z), yaw: r2(Math.atan2(-q.x, -q.z)), st: 'up', chair: 0 }; }),
      hits: [],
      ref: { x: 0, z: -R.z + 1, yaw: 0, st: 'walk' },
      chair: { on: 0, x: 0, z: 0 },
      light: { on: false, x: 0, z: 0 },
      hammer: null,
    };
    /** Exact positions; the state holds rounded ones. */
    const men = state.men.map((m) => ({ ...m }));
    const minds = new Map<Pid, Mind>(ctx.players.map((p) => [p.id, { vx: 0, vz: 0, vy: 0, left: 0, score: 0, last: null, aloneSince: 0, spared: -9, gx: 0, gz: 0, stunts: 0, perfect: 0, flops: 0, sore: 0, link: 0, think: rng.range(1.2, 2.8), mate: null, plan: 0, planFor: -1, tx: 0, tz: 0, wait: 0, join: Infinity }]));
    const man = (id: Pid) => men.find((m) => m.id === id)!, mind = (id: Pid) => minds.get(id)!;
    const pressed = new Map<number, number>();
    const ref = { ...state.ref, left: 0, tx: 0, tz: -R.z + 1, target: null as Pid | null, idle: 2 };
    let serial = 0, hits: Hit[] = [], stage: 'fight' | 'gather' | 'ready' | 'swing' | 'over' = 'fight', readyAt = 0, /** how many sold the hammer */ flown = 0, /** where the referee stands at the end */ refMark = { x: 1.95, z: 0.35 };
    ctx.control('all', PAD);

    const hud = () => ctx.hud({ scores: Object.fromEntries(ctx.ids.map((id) => [id, mind(id).score])) });
    hud();

    /** Whoever has the fewest points; between equals, whoever sold fewer punches. */
    const lastPlace = () => ctx.ids.slice().sort((a, b) => mind(a).score - mind(b).score || mind(a).perfect - mind(b).perfect || (a < b ? -1 : 1))[0]!;
    const set = (m: Fighter, st: Act, sec = 0) => { m.st = st; mind(m.id).left = sec; };
    const busy = (m: Fighter) => { mind(m.id).aloneSince = ctx.time; };
    const inLight = (m: Fighter) => state.light.on && Math.hypot(m.x - state.light.x, m.z - state.light.z) < LIGHT_R;

    ctx.after(CHAIR_AT, () => {
      const id = lastPlace(), m = man(id), a = Math.atan2(-m.z, -m.x);
      state.chair = { on: 1, x: r2(clamp(m.x + Math.cos(a) * 1.7, -R.x + 1, R.x - 1)), z: r2(clamp(m.z + Math.sin(a) * 1.7, -R.z + 1, R.z - 1)) };
      ctx.banner('A chair!', { sub: 'Three hits count double', color: '#ffcf5c' }); ctx.sfx('ooh'); ctx.sfx('bomb_drop', { vol: 0.5 }); ctx.emit('chair', { id });
      ctx.after(CHAIR_FALL, () => { state.chair = { ...state.chair, on: 2 }; ctx.sfx('wood'); ctx.emit('chairland'); });
    });
    const lightSpot = () => { const a = rng.range(0, TAU), k = rng.range(0.15, 0.6); state.light = { on: true, x: r2(Math.cos(a) * R.x * k), z: r2(Math.sin(a) * R.z * k) }; ctx.emit('light', state.light); ctx.sfx('spike', { vol: 0.25, rate: 0.7 }); };
    ctx.after(LIGHT_AT, () => { ctx.banner('Spotlight!', { sub: 'Fly out of it: double points', color: '#ffcf5c' }); ctx.sfx('sting_reveal', { vol: 0.7 }); lightSpot(); });
    for (const at of [6, 12]) ctx.after(LIGHT_AT + at, lightSpot);
    ctx.after(HAMMER_AT, gather);

    /** Everybody else forms a circle around whoever is last. */
    function gather() {
      stage = 'gather';
      hits = []; state.light = { ...state.light, on: false }; if (state.chair.on) state.chair = { ...state.chair, on: 0 };
      const by = lastPlace(), others = men.filter((m) => m.id !== by), start = rng.range(0, TAU);
      state.hammer = { by, a: start, from: 0, to: 0 };
      // Nearest places first, so that nobody has to cross the hammer.
      const around = others.map((m) => ({ m, a: (Math.atan2(m.z / R.z, m.x / R.x) - start + TAU * 2) % TAU })).sort((p, q) => p.a - q.a);
      around.forEach(({ m }, i) => { const a = start + ((i + 1) / (others.length + 1)) * TAU, b = mind(m.id); b.gx = Math.cos(a) * R.x * 0.6; b.gz = Math.sin(a) * R.z * 0.66; });
      const h = mind(by); h.gx = 0; h.gz = 0;
      for (const m of men) { m.chair = 0; if (m.st !== 'fly') { m.y = 0; set(m, 'up'); } }
      ref.target = null; ref.st = 'walk';
      ctx.banner('Grand finale!', { sub: `${ctx.player(by).name} has the hammer`, color: '#ffcf5c', sec: 1.8 });
      ctx.sfx('gong'); ctx.sfx('cheer', { vol: 0.6 }); ctx.emit('hammer', { by }); ctx.hud({ timer: null, label: 'Finale' });
      ctx.control(ctx.ids.filter((id) => id !== by), FLY_ONLY); ctx.control(by, SWING); ctx.buzz(by, 'win');
      ctx.after(1.9, () => { stage = 'ready'; readyAt = ctx.time; });
    }
    function swing() {
      const h = state.hammer!, others = men.filter((m) => m.id !== h.by), total = (others.length + 1) * BEAT, from = ctx.time + 0.9;
      stage = 'swing';
      state.hammer = { ...h, from, to: from + total };
      const order = others.map((m) => ({ m, a: (Math.atan2(m.z, m.x) - h.a + TAU * 2) % TAU }));
      for (const { m, a } of order) hits.push({ id: ++serial, by: 'hammer', on: m.id, from: r2(from + (a / TAU) * total - 0.95), at: r2(from + (a / TAU) * total), again: false });
      ctx.sfx('whoosh_big'); ctx.emit('swing');
      ctx.after(0.9 + total + 0.2, () => { if (flown === others.length) { give(h.by, SWEEP); hud(); ctx.emit('sweep', { by: h.by, p: SWEEP }); ctx.sfx('cheer_big', { vol: 0.8 }); } });
      ctx.after(0.9 + total + 1.25, end);
    }

    function give(id: Pid, pts: number) { const b = mind(id); b.score += pts; b.stunts++; }

    /** The FLY that belongs to these punches: everybody involved gets the same and the flyer takes off. It takes two to fake a fight. */
    function sell(m: Fighter, landed: Hit[], at: number) {
      let top = 0, wx = 0, wz = 0, dbl = false;
      const paid: { id: Pid; p: number }[] = [], again = landed.every((h) => h.again), cast = landed.filter((h) => h.by !== 'ref' && h.by !== 'hammer');
      for (const h of landed) { const err = Math.abs(at - h.at); top = Math.max(top, err <= PERFECT ? 3 : err <= GOOD ? 2 : 1); dbl ||= h.by !== 'hammer' && h.by !== 'ref' && (man(h.by).chair > 0 || inLight(m)); }
      const each = Math.max(1, Math.floor(((top + 1) * (dbl ? 2 : 1)) / (again ? 2 : 1))) + Math.max(0, cast.length - 1) * 2;
      for (const h of landed) {
        const from = h.by === 'ref' ? ref : man(h.by === 'hammer' ? state.hammer!.by : h.by), d = Math.hypot(m.x - from.x, m.z - from.z) || 1;
        wx += (m.x - from.x) / d; wz += (m.z - from.z) / d;
        if (h.by === 'ref') { ref.st = 'pose'; ref.left = 0.6; ref.target = null; continue; }
        if (h.by === 'hammer') { give(state.hammer!.by, HAMMER_PAY); paid.push({ id: state.hammer!.by, p: HAMMER_PAY }); continue; }
        const p = man(h.by), pb = mind(p.id);
        give(p.id, each); paid.push({ id: p.id, p: each });
        pb.last = m.id; mind(m.id).last = p.id; busy(p);
        if (p.chair > 0 && --p.chair === 0) { ctx.emit('chairgone', { id: p.id }); ctx.sfx('crumble', { vol: 0.5 }); }
        set(p, 'pose', 0.42); ctx.buzz(p.id, 'hit');
      }
      const b = mind(m.id), hammered = landed[0]!.by === 'hammer';
      const mine = hammered ? top : each;
      give(m.id, mine); paid.push({ id: m.id, p: mine });
      if (top === 3) b.perfect++;
      b.link = 1; if (hammered) flown++;
      hits = hits.filter((h) => !landed.includes(h) && h.on !== m.id && h.by !== m.id);
      const l = Math.hypot(wx, wz) || 1, far = hammered ? 5.6 : [0, 2.1, 3.7, 5.6][top]!, air = [0, 0.5, 0.64, 0.84][top]!;
      launch(m, wx / l, wz / l, far, air);
      ctx.sfx(top === 3 ? 'punch' : 'hit_soft', { rate: top === 3 ? 0.9 : 1.1 }); if (top === 3) { ctx.sfx('cheer', { vol: 0.45 }); ctx.sfx('fall_scream', { vol: 0.4, rate: rng.range(0.9, 1.3) }); } else if (top === 2) ctx.sfx('ooh', { vol: 0.3 });
      ctx.buzz(m.id, 'hit');
      ctx.emit('sell', { on: m.id, by: landed.map((h) => h.by), q: top, paid, dbl, again, x: r2(m.x), z: r2(m.z) });
      hud();
    }
    function launch(m: Fighter, dx: number, dz: number, far: number, air: number) {
      const b = mind(m.id);
      m.yaw = Math.atan2(-dx, -dz);
      b.vx = (dx * far) / air; b.vz = (dz * far) / air; b.vy = (GRAVITY / 2) * air; // back on the canvas after `air` seconds
      set(m, 'fly', air); busy(m);
      // Computer players like the oldest trick on television too.
      if (stage === 'fight') for (const o of men) if (o !== m && o.st === 'up' && Math.hypot(o.x - m.x, o.z - m.z) < 2.5 && rng.chance(0.1 + ctx.skill(o.id) * 0.35)) mind(o.id).join = ctx.time + rng.range(0.14, 0.32);
    }
    /** Fell for nothing: too early, or nobody was there. */
    function flop(m: Fighter, early: boolean) {
      const b = mind(m.id); b.flops++;
      for (const h of hits.filter((q) => q.on === m.id)) miss(h, true);
      hits = hits.filter((h) => h.on !== m.id && h.by !== m.id);
      set(m, 'flop', 0.95); busy(m);
      ctx.sfx('thud', { vol: 0.6 }); ctx.sfx('laugh', { vol: 0.4 }); ctx.buzz(m.id, 'lose'); ctx.emit('flop', { id: m.id, early });
    }
    /** The punch meets air (`early`) or a face that was not ready. */
    function miss(h: Hit, early: boolean) {
      if (h.by === 'ref') { ref.st = early ? 'pose' : 'sore'; ref.left = 0.9; ref.target = null; mind(h.on).aloneSince = ctx.time + 5; if (!early) { ctx.sfx('bonk', { vol: 0.6 }); ctx.emit('sore', { by: 'ref', on: h.on }); } return; }
      if (h.by === 'hammer') { if (!early) { ctx.sfx('boing', { vol: 0.6 }); ctx.emit('duck', { id: h.on }); } return; }
      const p = man(h.by);
      busy(p);
      if (early) { if (p.st === 'wind' || p.st === 'hang') set(p, 'whiff', 0.5); return; }
      mind(p.id).sore++; set(p, 'sore', 1);
      ctx.sfx('bonk'); ctx.sfx('aww', { vol: 0.35 }); ctx.buzz(p.id, 'lose'); ctx.emit('sore', { by: p.id, on: h.on });
    }

    function punch(m: Fighter) {
      const open = men.filter((o) => o !== m && o.st !== 'fly' && o.st !== 'down' && o.st !== 'flop');
      let best: Fighter | null = null, bs = Infinity;
      for (const o of open) {
        const d = Math.hypot(o.x - m.x, o.z - m.z), off = Math.abs(wrapAngle(Math.atan2(o.x - m.x, o.z - m.z) - m.yaw));
        if (d > REACH || (off > 1.35 && d > 1.8)) continue;
        const s = d + off * 1.8;
        if (s < bs) { bs = s; best = o; }
      }
      if (!best) { set(m, 'whiff', 0.4); ctx.sfx('swing', { vol: 0.5 }); return; }
      hits.push({ id: ++serial, by: m.id, on: best.id, from: r2(ctx.time), at: r2(ctx.time + WIND), again: mind(m.id).last === best.id && mind(best.id).last === m.id });
      set(m, 'wind', WIND); ctx.sfx('laser_charge', { vol: 0.22, rate: 1.7 }); ctx.buzz(best.id, 'tick');
    }

    function fly(m: Fighter, at: number) {
      const mine = hits.filter((h) => h.on === m.id), landed = mine.filter((h) => Math.abs(at - h.at) <= LATE);
      if (landed.length) {
        // Early by a hair: take off when the fist is there, not before.
        if (landed.some((h) => ctx.time >= h.at)) sell(m, landed, at); else for (const h of landed) if (!pressed.has(h.id)) pressed.set(h.id, at); // the first press counts: hammering the key is no plan
        return;
      }
      if (stage !== 'fight') { if (stage === 'swing' && mine.length) flop(m, true); return; }
      if (mine.length) { flop(m, true); return; }
      // Somebody sails past: going down with them is the oldest trick on television.
      const near = men.find((o) => o !== m && o.st === 'fly' && Math.hypot(o.x - m.x, o.z - m.z) < 2);
      if (near) {
        const q = mind(near.id), d = Math.hypot(q.vx, q.vz) || 1, b = mind(m.id);
        give(m.id, 1); give(near.id, 1); launch(m, q.vx / d, q.vz / d, 2.6, 0.55); b.last = near.id; b.link = q.link + 1;
        ctx.sfx(b.link > 2 ? 'combo4' : 'combo2'); ctx.sfx('hit_soft'); if (b.link > 2) ctx.sfx('cheer', { vol: 0.5 }); ctx.buzz(m.id, 'win'); ctx.emit('chain', { id: m.id, by: near.id, n: b.link }); hud();
        return;
      }
      if (ctx.time - mind(m.id).spared > 0.4) flop(m, false);
    }

    /** A cancelled punch must not make its target look silly. */
    function dropPunchesOf(id: Pid) { for (const h of hits) if (h.by === id) mind(h.on).spared = ctx.time; hits = hits.filter((h) => h.by !== id); }

    function end() {
      if (ctx.finished) return;
      stage = 'over';
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const id of ctx.ids) {
        const b = mind(id);
        scores[id] = b.score + Math.min(0.9, b.perfect * 0.02 + b.stunts * 0.001);
        display[id] = `${b.score} points`; stats[id] = { hits: b.stunts, falls: b.flops, correct: b.perfect };
      }
      ctx.sfx('cheer_big'); ctx.sfx('bell'); ctx.hud({ label: null });
      ctx.finish({ scores, display, stats }, { outro: 4.6 });
      const top = ctx.ids.slice().sort((a, b) => scores[b]! - scores[a]!), level = top.filter((id) => scores[id] === scores[top[0]!]), rest = top.slice(level.length), go = (id: Pid, x: number, z: number) => { const b = mind(id); b.gx = x; b.gz = z; };
      if (level.length > 1) {
        const q = marks(level.length, n);
        // In the order in which they stand, so that nobody has to walk through anybody.
        level.sort((a, b) => man(a).x - man(b).x).forEach((id, i) => go(id, q.win[i]!.x, q.win[i]!.z));
        rest.forEach((id, i) => go(id, q.rest[i]!.x, q.rest[i]!.z));
        refMark = q.ref; return;
      }
      go(top[0]!, 0, 0.9);
      // Two staggered rows left and right of the winner, the best ones nearest. The referee needs a gap on the right.
      const wide = n > 6 ? 0.95 : 1.3;
      rest.forEach((id, i) => { const j = i >> 1; go(id, i % 2 ? 3.35 + j * wide : -2.45 - j * wide, j % 2 ? -1.65 : -0.35); });
    }

    /** Walks somebody to their mark without a stick. */
    function toMark(m: Fighter, b: Mind, dt: number) {
      const dx = b.gx - m.x, dz = b.gz - m.z, d = Math.hypot(dx, dz), v = Math.min(8, d * 6);
      b.vx = damp(b.vx, d > 0.05 ? (dx / d) * v : 0, 14, dt); b.vz = damp(b.vz, d > 0.05 ? (dz / d) * v : 0, 14, dt);
      if (d > 0.35) m.yaw = dampAngle(m.yaw, Math.atan2(dx, dz), 12, dt);
      else m.yaw = dampAngle(m.yaw, stage === 'over' ? 0 : m.id === state.hammer?.by ? state.hammer.a : Math.atan2(-m.x, -m.z), 9, dt);
    }

    function move(m: Fighter, dt: number) {
      const b = mind(m.id), pad = ctx.pad(m.id), s = stick(pad), fighting = stage === 'fight';
      b.left = Math.max(0, b.left - dt);
      if (m.st === 'fly') {
        b.vy -= GRAVITY * dt; m.y += b.vy * dt;
        // Once across the ropes and back: they give, then they return the favour.
        if ((Math.abs(m.x) > R.x - 0.2 && b.vx * m.x > 0) || (Math.abs(m.z) > R.z - 0.2 && b.vz * m.z > 0)) {
          const side = Math.abs(m.x) > R.x - 0.2 && b.vx * m.x > 0 ? 'x' : 'z', v = Math.hypot(b.vx, b.vz);
          if (side === 'x') b.vx *= -0.55; else b.vz *= -0.55;
          ctx.sfx('spring', { vol: 0.5 }); ctx.emit('rope', { side, x: r2(m.x), z: r2(m.z), p: r2(clamp(v / 9, 0.3, 1)) });
        }
        if (m.y <= 0) { m.y = 0; b.vy = 0; set(m, 'down', 0.62); ctx.sfx('thud', { vol: 0.55 }); ctx.emit('land', { id: m.id, p: r2(clamp(Math.hypot(b.vx, b.vz) / 9, 0.2, 1)) }); }
      } else if (m.st === 'down' || m.st === 'flop' || m.st === 'sore') {
        const k = Math.exp(-(m.st === 'down' ? 5 : 9) * dt); b.vx *= k; b.vz *= k;
        if (b.left <= 0) set(m, 'up');
      } else if (m.st === 'pose' || m.st === 'whiff') {
        const k = Math.exp(-10 * dt); b.vx *= k; b.vz *= k;
        if (b.left <= 0) set(m, 'up');
      } else if (m.st === 'wind' || m.st === 'hang') {
        // The fist always arrives on time: only the FLY decides.
        const h = hits.find((q) => q.by === m.id);
        if (!h) { set(m, 'up'); return; }
        const o = man(h.on), dx = o.x - m.x, dz = o.z - m.z, d = Math.hypot(dx, dz) || 1, want = Math.max(0, d - CONTACT) / Math.max(0.05, h.at - ctx.time - 0.08);
        const v = Math.min(m.st === 'hang' ? 6 : 13, want);
        b.vx = damp(b.vx, (dx / d) * v, 22, dt); b.vz = damp(b.vz, (dz / d) * v, 22, dt);
        m.yaw = dampAngle(m.yaw, Math.atan2(dx, dz), 16, dt);
        if (m.st === 'wind' && ctx.time >= h.at) m.st = 'hang';
      } else if (!fighting) toMark(m, b, dt);
      else {
        const facing = hits.find((h) => h.on === m.id);
        b.vx = damp(b.vx, s.x * WALK, 13, dt); b.vz = damp(b.vz, s.y * WALK, 13, dt);
        if (s.m > 0.05) m.yaw = dampAngle(m.yaw, Math.atan2(s.x, s.y), 15, dt);
        else if (facing) { const p = facing.by === 'ref' ? ref : man(facing.by); m.yaw = dampAngle(m.yaw, Math.atan2(p.x - m.x, p.z - m.z), 9, dt); }
        if (state.chair.on === 2 && Math.hypot(state.chair.x - m.x, state.chair.z - m.z) < 1.05) {
          state.chair = { ...state.chair, on: 0 }; m.chair = 3;
          ctx.sfx('pickup'); ctx.sfx('ooh', { vol: 0.6 }); ctx.buzz(m.id, 'win'); ctx.emit('grab', { id: m.id });
        }
      }
      m.x += b.vx * dt; m.z += b.vz * dt;
      const edge = m.st === 'fly' ? -0.55 : 0.55;
      m.x = clamp(m.x, -R.x + edge, R.x - edge); m.z = clamp(m.z, -R.z + edge, R.z - edge);
    }

    function referee(dt: number) {
      ref.left = Math.max(0, ref.left - dt);
      if (ref.st === 'wind') {
        const h = hits.find((q) => q.by === 'ref');
        if (!h) { ref.st = 'walk'; ref.target = null; } else {
          const o = man(h.on), dx = o.x - ref.x, dz = o.z - ref.z, d = Math.hypot(dx, dz) || 1, v = Math.min(9, Math.max(0, d - CONTACT) / Math.max(0.05, h.at - ctx.time - 0.08));
          ref.x += (dx / d) * v * dt; ref.z += (dz / d) * v * dt; ref.yaw = dampAngle(ref.yaw, Math.atan2(dx, dz), 12, dt);
        }
        return;
      }
      if (ref.st !== 'walk') { if (ref.left <= 0) ref.st = 'walk'; return; }
      if (stage === 'fight') {
        const lone = men.filter((m) => m.st === 'up' && ctx.time - mind(m.id).aloneSince > LONELY && !hits.some((h) => h.on === m.id)).sort((p, q) => mind(p.id).aloneSince - mind(q.id).aloneSince)[0];
        if (lone && !ref.target) { ref.target = lone.id; ctx.sfx('whistle', { vol: 0.5 }); ctx.emit('ref', { on: lone.id }); }
        const t = ref.target && man(ref.target);
        if (t) {
          if (ctx.time - mind(t.id).aloneSince < 1 || t.st !== 'up') ref.target = null;
          else if (Math.hypot(t.x - ref.x, t.z - ref.z) < 2.7) { ref.st = 'wind'; hits.push({ id: ++serial, by: 'ref', on: t.id, from: r2(ctx.time), at: r2(ctx.time + REF_WIND), again: false }); ctx.buzz(t.id, 'tick'); return; }
          ref.tx = t.x; ref.tz = t.z;
        } else if ((ref.idle -= dt) <= 0) { ref.idle = rng.range(1.5, 3.5); ref.tx = rng.range(-0.8, 0.8) * R.x; ref.tz = rng.range(-0.95, -0.4) * R.z; }
      } else { ref.tx = stage === 'over' ? refMark.x : -R.x + 1.1; ref.tz = stage === 'over' ? refMark.z : -R.z + 1; }
      const dx = ref.tx - ref.x, dz = ref.tz - ref.z, d = Math.hypot(dx, dz), v = Math.min(ref.target || stage !== 'fight' ? 4.6 : 1.9, d * 4);
      if (d > 0.1) { ref.x += (dx / d) * v * dt; ref.z += (dz / d) * v * dt; }
      ref.yaw = dampAngle(ref.yaw, d > 0.4 ? Math.atan2(dx, dz) : 0, 7, dt);
      ref.x = clamp(ref.x, -R.x + 0.6, R.x - 0.6); ref.z = clamp(ref.z, -R.z + 0.6, R.z - 0.6);
    }

    return {
      state,
      tick(dt) {
        for (const m of men) move(m, dt);
        referee(dt);
        // Nobody stands inside anybody else.
        const solid = (m: Fighter) => m.st !== 'fly' && m.st !== 'down' && m.st !== 'flop';
        for (let i = 0; i < men.length; i++) for (let j = i + 1; j < men.length; j++) {
          const p = men[i]!, q = men[j]!;
          if (!solid(p) || !solid(q)) continue;
          const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 0.01, over = BODY * 2 - d;
          if (over > 0) { const k = (over / d) * 0.5 * Math.min(1, dt * 14); p.x -= dx * k; p.z -= dz * k; q.x += dx * k; q.z += dz * k; }
        }
        if (!ctx.finished) {
          for (const m of men) {
            const pad = ctx.pad(m.id), free = m.st === 'up';
            if (pad.bDown && (free || m.st === 'wind' || m.st === 'hang' || m.st === 'sore' || m.st === 'whiff' || (m.st === 'pose' && hits.some((h) => h.on === m.id)))) {
              const before = m.st; fly(m, pad.bAt);
              if ((before === 'wind' || before === 'hang') && (m.st as Act) !== before) dropPunchesOf(m.id);
            }
            if (pad.aDown && m.st === 'up' && stage === 'fight') punch(m);
          }
          if (stage === 'ready' && (ctx.pad(state.hammer!.by).aDown || ctx.time - readyAt > 3)) swing();
          for (const h of hits.slice()) {
            if (!hits.includes(h)) continue;
            const at = pressed.get(h.id), m = man(h.on);
            if (m.st === 'fly' || m.st === 'down') { hits = hits.filter((q) => q !== h); miss(h, true); continue; }
            if (at !== undefined && ctx.time >= h.at) { sell(m, hits.filter((q) => q.on === h.on && Math.abs(at - q.at) <= LATE), at); continue; }
            if (ctx.time > h.at + LATE + PRESS_SLACK) { hits = hits.filter((q) => q !== h); miss(h, false); }
          }
          if (stage === 'fight') ctx.hud({ timer: Math.max(0, Math.ceil(HAMMER_AT - ctx.time)), label: ctx.time < CHAIR_AT ? 'Round 1' : ctx.time < LIGHT_AT ? 'Round 2' : 'Round 3' });
        } else if (stage === 'over') for (const m of men) if (m.st !== 'fly') m.y = approach(m.y, 0, dt * 4);
        if (state.hits !== hits && (state.hits.length || hits.length)) state.hits = hits.slice();
        state.men = men.map((m) => ({ id: m.id, x: r2(m.x), y: r2(m.y), z: r2(m.z), yaw: r2(m.yaw), st: m.st, chair: m.chair }));
        state.ref = { x: r2(ref.x), z: r2(ref.z), yaw: r2(ref.yaw), st: ref.st };
      },
      bot(pid, pad, dt) {
        const m = man(pid), b = mind(pid), skill = ctx.skill(pid);
        if (stage === 'ready' && state.hammer!.by === pid) { if (ctx.time - readyAt > 0.5 + (1 - skill)) pad.tapA(); return; }
        const due = hits.filter((h) => h.on === pid).sort((p, q) => p.at - q.at)[0];
        if (due) {
          if (b.planFor !== due.id) {
            b.planFor = due.id;
            const puncher = due.by !== 'ref' && due.by !== 'hammer' ? mind(due.by) : null, leads = puncher && puncher.score > b.score + 6 && puncher.score >= Math.max(...ctx.ids.map((id) => mind(id).score));
            // Standing still while the leader winds up is a perfectly legal act of meanness.
            b.plan = rng.chance(leads ? 0.2 : 0.05) ? Infinity : due.at + rng.gauss() * (0.045 + (1 - skill) * 0.23) + (1 - skill) * 0.03;
          }
          if (ctx.time >= b.plan) { pad.tapB(); b.plan = Infinity; b.think = -9; }
          return; // hold still for the camera
        }
        if (m.st !== 'up' || stage !== 'fight') return;
        // Going down with somebody who sails past.
        if (b.join < ctx.time) { b.join = Infinity; if (men.some((o) => o !== m && o.st === 'fly' && Math.hypot(o.x - m.x, o.z - m.z) < 1.9)) { pad.tapB(); return; } }
        b.think -= dt;
        const go = (x: number, z: number, near: number) => { const dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz) || 1, k = clamp((d - near) / 0.8, 0, 1); pad.x = (dx / d) * k; pad.y = (dz / d) * k; return d; };
        if (state.chair.on === 2 && (state.chair.x - m.x) ** 2 + (state.chair.z - m.z) ** 2 < (3 + skill * 4) ** 2) { go(state.chair.x, state.chair.z, 0); return; }
        // Half of the show is offering your chin: pick a free corner, open your arms and wait for somebody.
        const crowd = (x: number, z: number) => men.reduce((k, o) => k + (o === m ? 0 : Math.max(0, 3 - Math.hypot(o.x - x, o.z - z))), 0);
        if (b.think <= -9) {
          b.think = rng.range(0.2, 0.9 - skill * 0.4); b.mate = null; b.wait = rng.chance(0.5) ? ctx.time + rng.range(1.8, 3.6) : 0;
          let best = Infinity;
          for (let i = 0; i < 5; i++) { const x = rng.range(-0.8, 0.8) * R.x, z = rng.range(-0.75, 0.8) * R.z, c = crowd(x, z) - (state.light.on && Math.hypot(x - state.light.x, z - state.light.z) < LIGHT_R ? 5 * skill : 0); if (c < best) { best = c; b.tx = x; b.tz = z; } }
        }
        if (b.wait > ctx.time) { go(b.tx, b.tz, 0.3); return; }
        const open = (o: Fighter) => o !== m && (o.st === 'up' || o.st === 'pose') && !hits.some((h) => h.on === o.id);
        let mate = b.mate ? man(b.mate) : null;
        if (!mate || !open(mate) || b.think < -2.4) {
          // Somebody new, somebody near, somebody who stands there waiting; preferably in the light.
          let best: Fighter | null = null, bs = Infinity;
          for (const o of men) if (open(o)) { const s = Math.hypot(o.x - m.x, o.z - m.z) + (o.id === b.last ? 5 * skill + 1 : 0) - (inLight(o) ? 3 * skill : 0) - (mind(o.id).wait > ctx.time ? 2 : 0) + crowd(o.x, o.z) * 0.5 + rng.range(0, 2); if (s < bs) { bs = s; best = o; } }
          mate = best; b.mate = best?.id ?? null; if (b.think < 0) b.think = rng.range(0.15, 0.7 - skill * 0.3);
        }
        if (!mate) { go(b.tx, b.tz, 0.3); return; }
        const d = go(mate.x, mate.z, 1.9 + (1 - skill) * 0.7);
        if (d < 3.2 && b.think <= 0) { const off = Math.abs(wrapAngle(Math.atan2(mate.x - m.x, mate.z - m.z) - m.yaw)); if (off < 0.7) { pad.tapA(); b.think = -9; } else { pad.x = (mate.x - m.x) / d * 0.5; pad.y = (mate.z - m.z) / d * 0.5; } }
      },
      timeout: () => ({ scores: Object.fromEntries(ctx.ids.map((id) => [id, mind(id).score])) }),
    };
  },
});
