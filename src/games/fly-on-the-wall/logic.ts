import { defineLogic, type BotPad, type Pid } from '@/shared/types';
import { clamp, clamp01, damp, lerp, stick } from '@/shared/math';
import { candles, CHEST, EDGE, FLY_R, gapOf, IN, seating, seats, SILL, sizeOf, SOUP, SWEET, TOOL_R } from './table';

/** Seconds at which the roast and the dessert are served, and when the kitchen closes. Practice lasts half a minute and still gets to the pudding. */
export const TIME = 60;
const MENU: [number, number] = [16, 43], TASTER: [number, number] = [9, 18];
/** From the key going down to the slam, per course. Nobody is hit before the whole family has seen it lift. */
export const WIND = [0.56, 0.5, 0.58];
/** After the slam: how long the tool lies there, and until it is ready again. The same for every size of family. */
export const LIE = 0.26, LOAD = 0.95;
/** After that long a tool that came down has left the picture. Put aside without coming down, by a sneeze or a face in the plate, it starts from here. */
export const GONE = LIE + 0.16;
/** Ready again, for somebody whose tool was pushed away. */
const SHOVED = 1.5;
/** Feet out of the soup first: between letting go of the key and being in the air. */
const UNSTICK = 0.07;
/** "Ah, ah" takes AH at least, but no nose sneezes before the fly has sat on it for ITCH: whoever is hasty warns it for longer. Gone is gone: then it is over after BLOW. */
const AH = 0.62, ITCH = 1.55, BLOW = 0.3;
/** The fly tumbles that long after the "choo". */
const TUMBLE = 1;
/** Nobody has to put up with a slipper hanging over their face for longer than MANNERS. Whoever does it again and again waits longer each time, until it is forgotten. */
const MANNERS = 1.2, FORGET = 9;
/** Face in the plate; after that nobody goes down again for a while. */
export const DIZZY = 1.2;
const STEADY = 3.2;
/** A hit fly is flat for this long, and nobody can touch it while it comes in through the window. */
const FLAT = 2.2, ENTER = 0.8;
/** Seconds before anything counts. */
const CALM = 2.5;
/** By size of the family, 3 to 7: hits that win, and how much a full second of sitting is worth. */
const NEED = [6, 7, 7, 8, 8], BITE = [0.088, 0.072, 0.078, 0.063, 0.062];
/** Computer players, by the same sizes: how long the family looks before it hits a friend, and how close a shadow may come before the fly is worried. In a crowd there is always one near. */
const CARE = [0.22, 0.33, 0.25, 0.47, 0.52], NERVE = [1, 1, 1, 0.8, 0.77];
/** First it looks around, then it eats faster and faster, up to GREED. Every splat makes it hungrier by HUNGER, and every bite fatter: the last ones are had at a fraction of the speed it came with. */
const LOOK = 0.12, GREED = 2.3, HUNGER = 0.25, SLIM = 1.1, FAT = 0.36;
/** A clean nose pays this share of a full one. A nose is licked clean in LICK seconds and takes REFILL to get dirty again. */
const CLEAN = 0.22, LICK = 3.4, REFILL = 9;
/** Two tools that come down within this time came down together. */
const TOGETHER = 0.13;
/** Points: a hit, a sneeze that led to one or a tool that came down with it, a meal spoilt by a near miss, a friend. */
const HIT = 10, HELP = 4, SHOO = 2, FRIEND = 1;

export interface Sitter {
  id: Pid;
  /** Where the shadow of the tool is. */
  x: number; y: number;
  m: 'aim' | 'wind' | 'load';
  /** When that began. While the tool is in the air: when the key went down. */
  at: number;
  /** How long it takes until the tool is ready again. */
  load: number;
  /** When the face went into the plate, when the sneeze began and when it will be out. Negative: it did not. */
  down: number; ah: number; choo: number;
  /** Food on the nose, 0 to 10. */
  dab: number;
}
export interface Fly {
  x: number; y: number;
  /** In the air, on a nose, tumbling after a sneeze, or flat as a stamp. */
  m: 'fly' | 'sit' | 'tumble' | 'flat';
  at: number; seat: number;
  /** Who hit it, as a seat. */
  by: number;
  /** Nobody can hit it before this. */
  safe: number;
  /** When it began to pull its feet out, or -1. */
  off: number;
  tp: number;
}
export type Mark = [seat: number, tool: number, dx: number, dy: number];
export type Stain = [x: number, y: number, tool: number, sweet: number];
export interface State {
  fly: Fly;
  /** From left to right. */
  crew: Sitter[];
  /** How full the fly is, 0 to 1000, and how often it was hit. */
  feast: number; hits: number; need: number;
  course: 0 | 1 | 2;
  /** When roast and dessert come. */
  menu: [number, number];
  /** Prints on faces and damage to the painting, for screens that come on late. */
  marks: Mark[]; stains: Stain[];
  /** Whose nose the raisin is on, or -1. */
  raisin: number;
  /** When each candle went out. */
  out: number[];
  /** The end: the fly, the family, or the family because dinner is over. */
  end: '' | 'fly' | 'hit' | 'time';
  /** Seats of those who did most for the family, once it has won. */
  top: number[];
}

/** What the simulation remembers about a sitter and no screen needs. */
interface Mind {
  vx: number; vy: number; /** the last moments of the shadow */ hx: Float64Array; hy: Float64Array;
  hits: number; helps: number; friends: number; shoos: number; steady: number; until: number; want: number; sat: number; /** how dark the key is, or -1 for the sneeze */ key: number; /** when the tool comes down, and the landing it was meant for */ slam: number; meal: number; /** how long it has been hanging over somebody's face, and how often it was sent away for that lately */ hang: number; cheek: number;
  // the computer's part
  ex: number; ey: number; roll: number; trig: number; sneeze: number; fool: number; spot: number; move: number; keen: number; careful: number;
}

/** Ticks that are remembered: longer than any tool is in the air. */
const PAST = 40;

export default defineLogic<State>({
  create(ctx) {
    const solo = ctx.solo!, order = seating(ctx.teams[1]!.map((id) => ({ id, char: ctx.player(id).char }))).map((p) => p.id), n = order.length;
    const spots = seats(n), size = sizeOf(n), wax = candles(n), brisk = Math.sqrt(gapOf(n) / 250), bite = BITE[n - 3] ?? 0.05, menu = ctx.practice ? TASTER : MENU, R0 = TOOL_R * size, r = FLY_R * size;
    const crew: Sitter[] = order.map((id, i) => ({ id, x: spots[i]!.x, y: CHEST, m: 'aim', at: -9, load: LOAD, down: -9, ah: -9, choo: -9, dab: 10 }));
    const fly: Fly = { x: SOUP.x, y: SOUP.y, m: 'fly', at: 0, seat: -1, by: -1, safe: CALM, off: -1, tp: 0 };
    const state: State = { fly, crew, feast: 0, hits: 0, need: NEED[n - 3] ?? 6, course: 0, menu, marks: [], stains: [], raisin: -1, out: wax.map(() => -9), end: '', top: [] };
    const minds: Mind[] = crew.map((c) => ({ vx: 0, vy: 0, hx: new Float64Array(PAST).fill(c.x), hy: new Float64Array(PAST).fill(c.y), hits: 0, helps: 0, friends: 0, shoos: 0, steady: -9, until: -9, want: -9, sat: -9, key: 9, slam: 0, meal: -1, hang: 0, cheek: 0, ex: 0, ey: 0, roll: 0, trig: 9, sneeze: 0, fool: 0, spot: -1, move: 0, keen: ctx.rng.range(0.7, 1.3), careful: ctx.rng.range(0.2, 1) }));
    const dabs = crew.map(() => 1), fx = new Float64Array(PAST).fill(fly.x), fy = new Float64Array(PAST).fill(fly.y);
    let tick = 0, vx = 0, vy = 0, feast = 0, far = 0, held = false, helper = -1, helpTill = 0, lastOff = -9, lastSeat = -1, lastHit = -9, lastSpot = -1, raisins = 0, raisinAt = 0, hushAt = 4, rung = false, pile = 0, pileOn = -1, pileAt = -9;
    /** The computer at the wings. */
    const bug = { goal: -1, plan: 0, stay: 2, scare: 0, react: 0.25, nerve: 1.2, wob: 0, dx: 0, dy: 0, flee: 0, ah: 0.5, dare: 0 };

    const due: number[] = [];

    const R = () => R0 * (state.course === 2 ? SWEET : 1);
    const ago = (list: Float64Array, sec: number) => list[(tick - clamp(Math.round(sec * 60), 0, PAST - 1) + PAST * 4) % PAST]!;
    // Tools that are still in the air when it ends come down, but nothing counts any more: the plate under the picture says how it stood.
    const hittable = (t: number) => fly.m !== 'flat' && t >= fly.safe && !ctx.finished;
    const shut = (i: number, t: number) => t - crew[i]!.down < DIZZY || state.raisin === i;

    /** Follows from the state alone, once a tick: a key that stays dark, or says the wrong word, is worse than a lost point. */
    function keys(t: number) {
      for (let i = 0; i < n; i++) {
        const c = crew[i]!, m = minds[i]!, sneeze = fly.seat === i, dark = sneeze ? -1 : t - c.down < DIZZY || (c.m === 'load' && t - c.at < c.load / 2) ? 1 : c.m === 'load' ? 0.5 : 0; if (m.key === dark) continue; m.key = dark;
        ctx.control(c.id, { kind: 'pad', stick: true, buttons: [{ id: 'a', label: sneeze ? 'Sneeze' : 'Swat', icon: sneeze ? 'drop' : 'hammer', color: sneeze ? '#8fd6e8' : '#e9bb55', ...(dark > 0 && { cooldown: dark }) }] });
      }
    }
    ctx.control(solo, { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'Land', icon: 'down', color: '#b8d65a', press: 'hold' }] });
    keys(0);
    const points = (i: number) => minds[i]!.hits * HIT + minds[i]!.helps * HELP + minds[i]!.shoos * SHOO - minds[i]!.friends * FRIEND;
    /** In per cent, and never 100 before it really is full. */
    const full = () => (state.end === 'fly' ? 100 : Math.min(99, Math.floor(state.feast / 10)));
    const hud = () => ctx.hud({ timer: Math.max(0, TIME - ctx.time), label: ['Soup', 'Roast', 'Dessert'][state.course]!, scores: { [solo]: `${full()}%`, ...Object.fromEntries(crew.map((c, i) => [c.id, Math.max(0, points(i))])) } });
    hud();

    function end(why: 'fly' | 'hit' | 'time') {
      if (ctx.finished) return;
      state.end = why; state.feast = why === 'fly' ? 1000 : state.feast;
      const pct = full(), many = (k: number, one: string, more: string) => `${k} ${k === 1 ? one : more}`;
      const scores: Record<Pid, number> = { [solo]: pct }, display: Record<Pid, string> = { [solo]: why === 'fly' ? 'Full' : `${pct}% full` }, stats: Record<Pid, Record<string, number>> = { [solo]: { falls: state.hits } };
      crew.forEach((c, i) => { const m = minds[i]!; scores[c.id] = points(i); display[c.id] = `${many(m.hits, 'splat', 'splats')}, ${many(m.friends, 'face', 'faces')}`; stats[c.id] = { hits: m.hits, falls: m.friends }; });
      if (why !== 'fly') { const best = Math.max(...crew.map((_, i) => points(i))); state.top = best > 0 ? crew.map((_, i) => i).filter((i) => points(i) === best) : []; }
      hud();
      ctx.finish({ scores, winner: why === 'fly' ? 0 : 1, display, stats }, { outro: 5.4, banner: why === 'fly' ? 'STUFFED!' : why === 'hit' ? 'SPLAT!' : 'KITCHEN CLOSED' });
    }

    /* ------------------------------------------------------------------ the fly */

    const weight = () => SLIM - FAT * feast;
    function leave(t: number, px = 0, py = 0) {
      const i = fly.seat; if (i < 0) return;
      minds[i]!.sat = t; lastOff = t; lastSeat = i; fly.seat = -1; fly.m = 'fly'; fly.at = t;
      const d = Math.hypot(px, py) || 1, k = 640 * brisk * weight(); vx = (px / d) * k; vy = (py / d) * k - (py > 0.3 * d ? 0 : 90);
      const c = crew[i]!; if (c.ah >= 0) c.choo = Math.min(c.choo, t + BLOW);
      ctx.emit('off', { s: i });
    }
    function wings(dt: number, t: number) {
      const pad = ctx.pad(solo), s = stick(pad);
      if (fly.m === 'flat') {
        if (t - fly.at < FLAT || ctx.finished) return;
        fly.m = 'fly'; fly.at = t; const side = ctx.rng.chance(0.5) ? 1 : -1; // through the window, or from behind the curtain: nobody always sits next to the door
        fly.x = side > 0 ? SILL.x : 1920 - SILL.x; fly.y = SILL.y; fly.safe = t + ENTER; fly.tp++; vx = 520 * side; vy = 60; ctx.emit('back');
      }
      if (!pad.a) held = false;
      if (fly.m === 'sit') {
        fly.x = spots[fly.seat]!.x; fly.y = spots[fly.seat]!.y;
        if (fly.off < 0 && !pad.a) { fly.off = t; ctx.emit('pull', { s: fly.seat }); }
        if (ctx.finished || (fly.off >= 0 && t - fly.off >= UNSTICK)) leave(t, s.m ? s.x : 0, s.m ? s.y : -1);
        return;
      }
      if (fly.m === 'tumble') {
        vx = damp(vx, 0, 2.2, dt); vy = damp(vy, 120, 2, dt);
        if (t - fly.at > TUMBLE) { fly.m = 'fly'; fly.at = t; }
      } else {
        // Landing: the nearest free nose pulls. Nowhere near one, the key only slows the fly down.
        let to = -1, best = 128 * size;
        if (pad.a && !held && t > 1.2 && !ctx.finished) for (let i = 0; i < n; i++) { const d = Math.hypot(spots[i]!.x - fly.x, spots[i]!.y - fly.y); if (d < best && !shut(i, t) && (i !== lastSeat || t - lastOff > 0.4)) { best = d; to = i; } }
        const top = 690 * brisk * weight() * (pad.a ? 0.55 : 1);
        if (to >= 0) {
          const p = spots[to]!, pull = Math.min(900 * brisk, best * 16); vx = ((p.x - fly.x) / (best || 1)) * pull; vy = ((p.y - fly.y) / (best || 1)) * pull;
          if (best < 16) {
            fly.m = 'sit'; fly.seat = to; fly.at = t; fly.off = -1; fly.x = p.x; fly.y = p.y; vx = vy = 0;
            fly.safe = Math.min(fly.safe, t); // whoever sits down to eat can be hit
            ctx.buzz(crew[to]!.id, [30, 40, 30]); ctx.emit('land', { s: to }); return;
          }
        } else { vx = damp(vx, s.x * top, 9, dt); vy = damp(vy, s.y * top, 9, dt); }
      }
      fly.x = clamp(fly.x + vx * dt, IN.x0 + r * 0.8, IN.x1 - r * 0.8); fly.y = clamp(fly.y + vy * dt, IN.y0 + r, IN.y1 - r);
    }
    function eat(dt: number, t: number) {
      const sitting = fly.m === 'sit' ? fly.seat : -1;
      for (let i = 0; i < n; i++) {
        const c = crew[i]!;
        if (i === sitting && t > CALM) {
          const sat = Math.min(GREED, t - Math.max(CALM, fly.at) - LOOK);
          if (sat > 0) { feast += bite * (1 + HUNGER * state.hits) * (0.15 + 0.85 * sat) * lerp(CLEAN, 1, dabs[i]!) * (state.course === 2 ? 2 : 1) * dt; dabs[i] = Math.max(0, dabs[i]! - dt / LICK); }
        } else if (i !== sitting) dabs[i] = Math.min(1, dabs[i]! + dt / REFILL);
        c.dab = Math.ceil(dabs[i]! * 10);
      }
      // Far from every nose for a while: the stomach remembers.
      const near = spots.some((p) => Math.hypot(p.x - fly.x, p.y - fly.y) < 250 * size);
      far = fly.m === 'fly' && !near && t > fly.safe ? far + dt : 0;
      if (far > 2) { feast = Math.max(0, feast - 0.014 * dt); if (Math.floor(far) !== Math.floor(far - dt)) ctx.emit('rumble'); }
      state.feast = Math.round(feast * 1000);
      if (feast > 0.88 && !rung) { rung = true; ctx.emit('nearly', { k: 'fly' }); }
      if (feast >= 1) end('fly');
    }

    /* ------------------------------------------------------------------ the family */

    function slam(i: number, t: number) {
      const c = crew[i]!, m = minds[i]!, tool = ctx.player(c.id).slot, sweet = state.course === 2 ? 1 : 0, back = t - c.at, before = points(i);
      c.m = 'load'; c.at = t; c.load = LOAD;
      const d = Math.hypot(fly.x - c.x, fly.y - c.y);
      // What counts is the moment the thumb went down: whoever had the fly under the shadow then reaches a little further.
      const had = Math.hypot(ago(fx, back) - c.x, ago(fy, back) - c.y) < R() * 0.9;
      const face = spots.findIndex((p) => Math.hypot(p.x - c.x, p.y - 14 - c.y) < R() * 0.62 + 44 * size);
      let what: 'fly' | 'face' | 'raisin' | 'wall' | 'table' = c.y > EDGE ? 'table' : 'wall';
      // And whoever hits the face it sits on has hit it, wherever the edge of the tool is.
      const on = (face >= 0 && face === fly.seat) || d < reach(had ? 1.15 : 0.95), joined = on && fly.m === 'flat' && t - lastHit < TOGETHER;
      // Down on it together: the splat is for whoever was first, and nobody goes home without anything.
      if (joined && !ctx.finished) m.helps++;
      if (on && hittable(t)) { what = 'fly'; splat(i, t); }
      else if (face >= 0 && state.raisin === face) { what = 'raisin'; state.raisin = -1; raisinAt = t + 12; }
      else if (face >= 0) what = 'face';
      // It sat there when the tool went up and does not any more: no hit, but no meal either.
      const shoo = what !== 'fly' && m.meal >= 0 && !(fly.m === 'sit' && fly.at === m.meal) && t - lastHit > 1; if (shoo && !ctx.finished) m.shoos++;
      if (face >= 0) { pile = face === pileOn && t - pileAt < 0.8 ? pile + 1 : 1; pileOn = face; pileAt = t; }
      if (face >= 0) {
        // Everybody who aimed at the same fly is forgiven.
        const fair = what !== 'face' || joined || t < CALM || (t - lastHit < 0.6 && lastSpot === face);
        state.marks = [...state.marks, [face, tool, Math.round(clamp(c.x - spots[face]!.x, -46 * size, 46 * size)), Math.round(clamp(c.y - spots[face]!.y, -74 * size, 20 * size))] as Mark].slice(-40);
        if (!fair && !ctx.finished) m.friends++;
        down(face, t, i, fair);
      } else if (what !== 'fly') state.stains = [...state.stains, [Math.round(c.x), Math.round(c.y), tool, sweet] as Stain].slice(-36);
      if (state.course > 0 && !ctx.finished) wax.forEach((x, k) => { if (Math.abs(c.x - x) < 190 && c.y > 470 && t - state.out[k]! > 5) { state.out = state.out.map((o, j) => (j === k ? t : o)); ctx.emit('candle', { k }); } });
      ctx.emit('slam', { i, x: Math.round(c.x), y: Math.round(c.y), what, s: face, sweet, n: face >= 0 ? pile : 0, pts: points(i) - before }); hud();
      if (what === 'fly' && state.hits >= state.need) end('hit');
    }
    function splat(i: number, t: number) {
      const m = minds[i]!;
      if (fly.seat >= 0) { lastSpot = fly.seat; minds[fly.seat]!.sat = t; const c = crew[fly.seat]!; if (c.ah >= 0) c.choo = Math.min(c.choo, t + BLOW); fly.seat = -1; } else lastSpot = -1;
      fly.m = 'flat'; fly.at = t; fly.by = i; lastHit = t; m.hits++; state.hits++; vx = vy = 0; held = true;
      fly.x = clamp(fly.x, crew[i]!.x - 40 * size, crew[i]!.x + 40 * size); fly.y = clamp(fly.y, crew[i]!.y - 40 * size, crew[i]!.y + 40 * size);
      if (helper >= 0 && helper !== i && t < helpTill) { minds[helper]!.helps++; ctx.emit('help', { i: helper }); ctx.buzz(crew[helper]!.id, 'win'); }
      helper = -1;
      ctx.buzz(solo, 'hit'); ctx.buzz(crew[i]!.id, 'win');
      if (state.hits === state.need - 1) ctx.emit('nearly', { k: 'crew' });
    }
    function down(j: number, t: number, i: number, fair: boolean) {
      const c = crew[j]!, m = minds[j]!, falls = t > m.steady;
      ctx.buzz(c.id, 'hit'); ctx.emit('ouch', { s: j, i, falls, fair });
      if (!falls) return;
      c.down = t; m.steady = t + DIZZY + STEADY; c.ah = c.choo = -9; dabs[j] = 1;
      if (c.m === 'wind') { c.m = 'load'; c.at = t - GONE; c.load = LOAD + GONE; }
    }
    function choo(i: number, t: number) {
      const c = crew[i]!, p = spots[i]!, d = Math.hypot(fly.x - p.x, fly.y - p.y);
      c.ah = c.choo = -9; c.m = 'load'; c.at = t - GONE; c.load = LOAD + GONE;
      const got = hittable(t) && (fly.seat === i || d < 130 * size);
      if (got) {
        if (fly.seat >= 0) { minds[fly.seat]!.sat = t; fly.seat = -1; }
        const a = -Math.PI / 2 + ctx.rng.range(0.5, 1.15) * (p.x > 1250 ? -1 : p.x < 670 ? 1 : ctx.rng.chance(0.5) ? 1 : -1);
        fly.m = 'tumble'; fly.at = t; vx = Math.cos(a) * 900 * size; vy = Math.sin(a) * 640 * size; held = true;
        helper = i; helpTill = t + 2.3; ctx.buzz(solo, 'hit');
      }
      // It also blows away whatever the others were holding over this nose.
      crew.forEach((o, j) => { const dx = o.x - p.x, dy = o.y - p.y, e = Math.hypot(dx, dy) || 1; if (j !== i && o.m !== 'wind' && e < 300 * size) { const k = (1 - e / (300 * size)) * 1900; minds[j]!.vx += (dx / e) * k; minds[j]!.vy += (dy / e) * k; } });
      ctx.buzz(c.id, 'tick'); ctx.emit('choo', { s: i, got });
    }
    /** How far from the middle of a tool a fly on a nose is hit. */
    const reach = (k = 0.95) => R() * k + r * (0.45 + feast * 0.35);
    /** Waiting where a nose can be hit would keep the fly off it for good. So its owner pushes the thing away, and it has to be picked up again. While there is no fly in the room nobody is waiting for one: people stand still where they have just hit it. */
    function parked(i: number, t: number, dt: number) {
      const c = crew[i]!, m = minds[i]!, j = spots.findIndex((p, k) => k !== i && k !== fly.seat && t - crew[k]!.down > DIZZY && Math.hypot(p.x - c.x, p.y - c.y) < reach());
      m.cheek = Math.max(0, m.cheek - dt / FORGET);
      m.hang = j < 0 || t < CALM || fly.m === 'flat' || ctx.finished ? Math.max(0, m.hang - dt * 1.5) : m.hang + dt; if (m.hang < MANNERS / (1 + m.cheek * 0.4)) return;
      const p = spots[j]!, dx = c.x - p.x, side = dx || (j < i ? 1 : -1); m.hang = 0; m.vx = Math.sign(side) * 2100 * size; m.vy = 1300 * size; c.m = 'load'; c.at = t - LIE; c.load = SHOVED * (1 + m.cheek); m.cheek = Math.min(1.4, m.cheek + 0.7); ctx.buzz(c.id, 'tick'); ctx.emit('mind', { s: j, i });
    }
    function family(dt: number, t: number) {
      for (let i = 0; i < n; i++) {
        const c = crew[i]!, m = minds[i]!, pad = ctx.pad(c.id), s = stick(pad), dizzy = t - c.down < DIZZY;
        if (pad.aDown && !ctx.finished) { m.want = t; m.until = clamp(pad.aAt, t - 0.2, t); }
        if (c.m === 'aim') parked(i, t, dt); else m.hang = 0;
        if (c.m !== 'wind' && (c.m !== 'load' || t - c.at > LIE)) {
          const top = dizzy ? 0 : 640 * brisk; m.vx = damp(m.vx, s.x * top, 10, dt); m.vy = damp(m.vy, s.y * top, 10, dt);
          c.x = clamp(c.x + m.vx * dt, IN.x0 + 40, IN.x1 - 40); c.y = clamp(c.y + m.vy * dt, IN.y0 + 50, IN.y1 - 50);
        }
        m.hx[tick % PAST] = c.x; m.hy[tick % PAST] = c.y;
        if (c.ah >= 0) { if (t >= c.choo) choo(i, t); continue; }
        if (c.m === 'load' && t - c.at >= c.load && !dizzy) { c.m = 'aim'; c.at = t; }
        if (c.m === 'wind') {
          // It sat down on the one who swings: the sneeze waits until the tool is down.
          if (fly.seat === i && t - m.want < 0.16 && m.until >= fly.at - 0.05) m.want = t;
          if (t >= m.slam) due.push(i); continue;
        }
        if (t - m.want > 0.16 || dizzy || t < 0.5) continue;
        // The word on the key when the thumb went down decides, not the one it has now.
        const sat = (fly.seat === i && fly.m === 'sit' && m.until >= fly.at - 0.05) || (fly.seat !== i && m.until <= m.sat + 0.18);
        if (sat) { m.want = -9; c.ah = t; c.choo = Math.max(t + AH, fly.seat === i ? fly.at + ITCH : 0); m.sat = -9; ctx.emit('ah', { s: i }); if (fly.seat === i) ctx.buzz(solo, [20, 60, 20, 60, 40]); continue; }
        if (c.m !== 'aim') continue;
        m.want = -9; c.m = 'wind';
        const late = Math.min(t - m.until, 0.2); c.at = t - late; c.x = ago(m.hx, late); c.y = ago(m.hy, late); m.vx = m.vy = 0;
        // However late the press arrives, everybody sees the tool go up before it comes down.
        m.slam = Math.max(c.at + WIND[state.course]!, t + 0.16); m.meal = fly.m === 'sit' && Math.hypot(fly.x - c.x, fly.y - c.y) < R() * 1.05 ? fly.at : -1;
        ctx.emit('lift', { i });
      }
      // Whoever pressed first comes down first, wherever they sit.
      if (due.length > 1) due.sort((a, b) => minds[a]!.slam - minds[b]!.slam);
      for (const i of due) if (crew[i]!.m === 'wind') slam(i, t);
      due.length = 0;
    }

    /* ------------------------------------------------------------------ dinner */

    function serve(t: number) {
      const k = t >= menu[1] ? 2 : t >= menu[0] ? 1 : 0;
      if (k !== state.course) {
        state.course = k; ctx.emit('course', { k }); if (k === 1) raisinAt = t + 3.5;
      }
      if (state.course > 0 && raisins < 2 && state.raisin < 0 && t > raisinAt && t < TIME - 6) {
        const free = crew.map((_, i) => i).filter((i) => fly.seat !== i && Math.hypot(fly.x - spots[i]!.x, fly.y - spots[i]!.y) > 260 && t - crew[i]!.down > DIZZY);
        if (free.length) { state.raisin = ctx.rng.pick(free); raisins++; raisinAt = t; ctx.emit('raisin', { s: state.raisin }); }
      }
      if (state.raisin >= 0 && t - raisinAt > 9) { ctx.emit('plop', { s: state.raisin }); state.raisin = -1; raisinAt = t + 9; }
      // "Hold still." Somebody always says it.
      if (fly.m === 'sit' && t - fly.at > 0.55 && t > hushAt && !ctx.finished) {
        const over = crew.findIndex((c, i) => i !== fly.seat && c.m !== 'load' && Math.hypot(c.x - fly.x, c.y - fly.y) < 250 * size);
        if (over >= 0) { hushAt = t + 8; ctx.emit('hush', { by: over, k: ctx.rng.int(0, 5) }); }
      }
    }

    return {
      state,
      tick(dt) {
        const t = ctx.time; tick++;
        wings(dt, t); fx[tick % PAST] = fly.x; fy[tick % PAST] = fly.y;
        family(dt, t); keys(t);
        if (ctx.finished) return;
        eat(dt, t); if (!ctx.finished) serve(t);
        if (Math.floor(t * 4) !== Math.floor((t - dt) * 4)) hud();
        if (t >= TIME) end('time');
      },
      bot(pid, pad, dt) { if (pid === solo) pilot(pad, dt); else swatter(order.indexOf(pid), pad, dt); },
    };

    /* ------------------------------------------------------------------ the computer plays */

    /** With wings: picks a dirty nose with few shadows over it, gets greedy, and is scared a moment too late. */
    function pilot(pad: BotPad, dt: number) {
      const t = ctx.time, sk = ctx.skill(solo), b = bug, lag = lerp(0.3, 0.14, sk);
      pad.x = pad.y = 0;
      if (fly.m === 'flat' || fly.m === 'tumble') { pad.a = false; b.goal = -1; b.scare = 0; b.plan = t + 0.2; return; }
      /** How close the nearest ready tool was to a place a moment ago, in its own radius. */
      const danger = (x: number, y: number, skip = -1) => { let d = 9; for (let i = 0; i < n; i++) { const c = crew[i]!, m = minds[i]!; if (i === skip || t - c.down < DIZZY - 0.3 || (c.m === 'load' && t - c.at < c.load - 0.35)) continue; d = Math.min(d, Math.hypot(ago(m.hx, lag) - x, ago(m.hy, lag) - y) / R() - (c.m === 'wind' && t - c.at > lag ? 0.35 : 0)); } return d; };
      if (fly.m === 'sit') {
        const i = fly.seat, sat = t - fly.at, near = danger(fly.x, fly.y, i), worry = near < b.nerve * NERVE[n - 3]!;
        if (fly.off >= 0) { pad.a = false; pad.x = b.dx; pad.y = b.dy; return; }
        b.scare = worry ? b.scare + dt * (near < 1.1 ? 1.5 : 0.8) : Math.max(0, b.scare - dt * 2);
        const sneeze = crew[i]!.ah >= 0 && t - crew[i]!.ah > 0.3 && t > crew[i]!.choo - b.ah; b.dare = t + 1.5;
        pad.a = !(b.scare > b.react || sat > b.stay || sneeze);
        if (!pad.a) {
          let ax = 0, ay = -0.6; for (let j = 0; j < n; j++) { const c = crew[j]!, dx = fly.x - c.x, dy = fly.y - c.y, d = Math.hypot(dx, dy) || 1; if (d < 420) { ax += (dx / d) * (420 - d) / 200; ay += (dy / d) * (420 - d) / 200; } }
          const d = Math.hypot(ax, ay) || 1; b.dx = ax / d; b.dy = ay / d; pad.x = b.dx; pad.y = b.dy; b.flee = t + ctx.rng.range(0.25, 0.55); b.goal = -1; b.plan = b.flee; b.scare = 0;
        }
        return;
      }
      pad.a = false;
      if (t < b.flee) { pad.x = b.dx; pad.y = b.dy; return; }
      b.wob += dt * 7;
      if (b.goal >= 0 && (shut(b.goal, t) || (danger(spots[b.goal]!.x, spots[b.goal]!.y, b.goal) < 1.5 && t > b.plan && t < b.dare))) b.goal = -1;
      if (b.goal < 0 && t > b.plan) {
        let best = -1, top = -1e9;
        for (let i = 0; i < n; i++) {
          if (shut(i, t)) continue;
          const p = spots[i]!, w = dabs[i]! * 2.2 + Math.min(2.6, danger(p.x, p.y, i)) * 1.5 - Math.hypot(p.x - fly.x, p.y - fly.y) / 620 - (i === lastSeat && t - lastOff < 2 ? 1.2 : 0) + ctx.rng.range(0, 1.4 - sk * 0.7);
          if (w > top) { top = w; best = i; }
        }
        b.goal = best; b.plan = t + 0.7; b.stay = ctx.rng.range(1.2, 2.9) * (1 + Math.max(0, t - 40) / 60); b.react = lerp(0.42, 0.2, sk) * ctx.rng.range(0.6, 2); b.nerve = ctx.rng.chance(0.4) ? 0.6 : ctx.rng.range(0.8, 1.15); b.ah = ctx.rng.range(0.02, 0.5) + sk * 0.12;
      }
      if (b.goal < 0) { pad.x = Math.cos(b.wob * 0.5) * 0.7; pad.y = Math.sin(b.wob * 0.7) * 0.7; return; }
      const p = spots[b.goal]!, dx = p.x - fly.x, dy = p.y - fly.y, d = Math.hypot(dx, dy) || 1, sway = Math.sin(b.wob) * 0.45 * Math.min(1, d / 300);
      pad.x = dx / d - (dy / d) * sway; pad.y = dy / d + (dx / d) * sway;
      if (d < 118 * size) pad.a = true;
    }

    /** With a tool: some chase, some wait at a dirty nose, and all of them see the fly where it was a moment ago. */
    function swatter(i: number, pad: BotPad, dt: number) {
      const t = ctx.time, c = crew[i]!, m = minds[i]!, sk = ctx.skill(c.id), lag = lerp(0.34, 0.16, sk), px = ago(fx, lag), py = ago(fy, lag);
      pad.a = false; pad.x = pad.y = 0;
      if (t - c.down < DIZZY || ctx.finished) return;
      if (fly.seat === i) {
        // On my own nose: sneeze, or trust the family?
        if (m.sneeze <= 0) m.sneeze = ctx.rng.chance(0.5) ? t + ctx.rng.range(0.35, 1.2) : t + 99;
        if (t > m.sneeze && c.ah < 0) { pad.a = true; m.sneeze = t + 99; }
        pad.x = Math.sin(t * 2 + i) * 0.2; return;
      }
      m.sneeze = 0;
      if ((m.roll -= dt) <= 0) {
        m.roll = ctx.rng.range(0.45, 1.1); const a = ctx.rng.range(0, 6.28), e = ctx.rng.range(0, 1) * lerp(95, 42, sk) * size; m.ex = Math.cos(a) * e; m.ey = Math.sin(a) * e;
        if (ctx.rng.chance(0.4)) m.spot = ctx.rng.int(0, n - 1);
      }
      const seen = fly.m !== 'flat' && t > fly.safe - 0.2, sitting = fly.m === 'sit' && t - fly.at > lag, chase = m.keen > (n < 5 ? 0.78 : 0.92) || sitting || fly.m === 'tumble';
      let gx: number, gy: number, still = false;
      if (state.raisin >= 0 && m.fool !== raisins && t - raisinAt > 0.5) { m.fool = raisins; if (ctx.rng.chance(0.42 - sk * 0.3)) m.trig = -2 - t; }
      const fooled = m.trig < -1 && state.raisin >= 0 && t + m.trig + 2 < 2.5;
      if (fooled) { gx = spots[state.raisin]!.x + m.ex * 0.4; gy = spots[state.raisin]!.y + m.ey * 0.4; still = true; }
      else if (seen && chase) { gx = px + m.ex * (sitting ? 0.75 : 1.3); gy = py + m.ey * (sitting ? 0.75 : 1.3); still = sitting; }
      else {
        // Waiting beside a nose, not on it: a shadow on the nose keeps the fly away. And never quite still, or it looks as if nobody held it.
        const s = spots[m.spot < 0 || m.spot === i ? (i + 1) % n : m.spot]!; gx = s.x + (i % 2 ? 1 : -1) * 190 * size + m.ex + Math.sin(t * 1.7 + i * 2.1) * 46 * size; gy = s.y + 172 * size + m.ey + Math.cos(t * 1.1 + i) * 30 * size;
      }
      const dx = gx - c.x, dy = gy - c.y, d = Math.hypot(dx, dy), go = clamp01(d / 130);
      if (d > 14) { pad.x = (dx / d) * go; pad.y = (dy / d) * go; }
      if (c.m !== 'aim' || t < CALM - 0.4) { m.move = t + lerp(0.34, 0.1, sk) * ctx.rng.range(0.6, 1.6); return; }
      const tx = fooled ? spots[state.raisin]!.x : px, ty = fooled ? spots[state.raisin]!.y : py, off = Math.hypot(tx - c.x, ty - c.y) / R();
      if (!(fooled || seen) || off > 0.95) { m.move = Math.max(m.move, t + lerp(0.2, 0.06, sk)); return; }
      // Over a friend's face the careful ones look twice.
      const face = spots.some((p, j) => j !== i && Math.hypot(p.x - c.x, p.y - 14 - c.y) < R() * 0.62 + 44 * size);
      // When one swings, they all swing.
      const swept = sitting && off < 0.8 && crew.some((o) => o !== c && o.m === 'wind' && t - o.at > 0.06 && Math.hypot(o.x - c.x, o.y - c.y) < R() * 1.6);
      if (swept ? ctx.rng.chance(dt * 11) : still ? t > m.move + m.careful * CARE[n - 3]! : ctx.rng.chance(dt * (fly.m === 'tumble' ? 7 : (face ? 0.35 : 1.5) * m.keen))) { pad.a = true; m.move = t + 0.4; if (fooled) m.trig = 9; }
    }
  },
});
