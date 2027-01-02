import { defineLogic, type ControllerSpec, type GameResult, type Pid, type Stroke } from '@/shared/types';
import { clamp, clamp01, damp, lerp, TAU } from '@/shared/math';
import { doodle, penTime } from './bots';
import { at, build, carAt, drape, drive, granted, GROUND, lay, LEFT, LOW, HIGH, pack, RIGHT, sampleAt, SPOT, wild, WISHES, WIDE, worth, type Hold, type Track, type Wish } from './track';

/** Seconds to draw, per ride, and while practising. Phones hand over what is there at the last moment, which takes a little. */
const DRAW = [18, 15, 14], TRY = 14, GRACE = 0.7, /** when all but those who drew nothing last time are done after so many seconds, these get a few more */ SOON = 9, HURRY = 2.5;
/** Up to this many players there is a third ride, without posts. */
const THREE = 6;
/** Seconds an ordinary piece takes by party size, and the same for each ride: first to learn, then to scream. */
const SEC = [3.1, 2.45, 2, 2.5, 2.3];
export const pace = (n: number, ride: number, rides: number) => SEC[n - 4]! * (ride ? (ride === rides - 1 ? 0.95 : 1) : 1.3);
/** The sheets come off one by one, the pieces slide together, everybody looks at the whole thing (and reads the board on the first and the last ride), and the camera dives in. Seconds from the start of it. */
export const reveal = (n: number, ride: number) => { const each = (n > 6 ? 0.4 : 0.52) * (ride ? 0.85 : 1), first = 0.7, join = first + n * each + 0.5, dive = join + (ride === 1 && n <= THREE ? 1.4 : 2); return { each, first, join, dive, done: dive + 1.3 }; };
/** Seconds the train rests at home between two rides, for the photo and the numbers. */
export const HOME = 3.5;
/** A rider may have the hands up for this long on a spot, all in all: thumbs, television and Wi-Fi are late. Hammering the key does not count as holding. */
const SLACK = 0.22;
/** Thrown out: so long at least on the scarf, taps to climb back in, and after this long it happens by itself. */
const FLAP = 2.5, PULLS = 7, RESCUE = 6.5;
/** Share of the ride everybody has to scream at full voice to fill the meter. */
const GOAL = [0.29, 0.3, 0.315, 0.28, 0.29];
/** What a granted wish and a seam that fits are worth: a share of the meter if everybody manages, and points for whoever drew them. A rider overboard costs the builder. */
const WISH = { meter: 0.2, points: 8 }, SEAM = { meter: 0.1, points: 4 }, LOST = 2;
/** What a flight costs the one who did not hold on. Without it, nobody would ever have to touch the phone. */
const OOPS = 7;

/** When the train is home for good, the photo hangs there for this long, then comes the most feared builder. */
export const FEARED = 3.3;
/** 0 asleep, 1 a bit of fun, 2 wild, 3 mad. */
export const grade = (w: number) => (w < 0.15 ? 0 : w < 0.5 ? 1 : w < 0.64 ? 2 : 3);

export interface Rider { id: Pid; /** hands in the air */ up: 0 | 1; /** game time of the flight out of the seat, 0 = sitting */ out: number; /** 0 to 1 on the way back in */ pull: number; /** brought something back from the pond */ croc?: 1 }
/** Who did what when the camera went off: 0 hung on, 1 had the arms up, 2 was on the way out. In the order of the cars. `k`: whose piece. */
export interface Photo { k: number; who: [Pid, 0 | 1 | 2][] }
export interface State {
  ph: 'draw' | 'show' | 'ride' | 'home' | 'end';
  /** When this phase began, in game time. */ at: number;
  ride: number; rides: number;
  /** The builders in the order of their pieces. */ order: Pid[];
  /** Heights of the posts, one more than there are pieces. Empty when people have to agree. */ posts: number[];
  done: Pid[];
  /** What is under the cloth of whoever is done: its outline, and how wild it is. Everybody may guess. */ lumps: Record<Pid, { d: number[]; w: number }>;
  /** What computer players call across the workbench. */ said: Record<Pid, string>;
  /** The lines, packed. Empty while people draw. */ pieces: number[][]; blank: number[];
  wishes: { w: Wish; ok: 0 | 1 }[];
  /** Where the engine's nose is along the line. */ prog: number;
  /** From the front of the train to the back. */ riders: Rider[];
  /** 0 to 1, over all rides. */ meter: number;
  /** Screams heard on each piece of this ride, and how many flew out there. */ loud: number[]; lost: number[];
  photo: Photo | null;
  end: null | { ok: boolean; feared: Pid; lost: number; loud: number };
}
interface Mind { ride: number; built: number; extra: number; lost: number; falls: number; /** points lost again, own flights and other people's. Nobody goes below zero: then the next scream counts again. */ paid: number; loud: number; loose: number; phew: boolean; pulls: number; drew: boolean; near: Hold | null; /** computer players */ plan: { at: number; p: number[] } | null; calls: { at: number; text: string }[]; hold: Hold | null; lead: number; tail: number; tap: number; shy: number }

/** Level 1 to 5 of the ruler on the sheet when there are no posts. */
const levelY = (k: number) => lerp(LOW, HIGH, (k - 1) / 4);
const WOOD = '#c08a50', CHALK = '#9aa0b5', LAMP = '#ffb020', TEA = '#e0654a';
const stick = (c: string, w: number, ...p: number[]): Stroke => ({ c, w, p });
const circle = (c: string, w: number, x: number, y: number, r: number): Stroke => stick(c, w, ...Array.from({ length: 25 }, (_, i) => [x + Math.cos((i / 24) * TAU) * r, y + Math.sin((i / 24) * TAU) * r]).flat().map(Math.round));
const DIGITS: Record<number, number[]> = { 1: [-6, -14, 4, -22, 4, 22], 2: [-12, -12, -4, -22, 8, -20, 11, -8, -12, 22, 13, 22], 3: [-11, -20, 10, -20, -1, -4, 11, 6, 6, 20, -12, 20], 4: [7, 22, 7, -22, -13, 8, 14, 8], 5: [11, -21, -9, -21, -11, -3, 6, -4, 12, 9, 4, 21, -12, 19] };

function sheet(a: number | null, b: number | null, wish: Wish | null): Stroke[] {
  const out = [stick(CHALK, 6, 20, GROUND, 980, GROUND)];
  const post = (x: number, y: number) => { out.push(stick(WOOD, 24, x, GROUND - 14, x, y + 20), stick(TEA, 30, x - 20, y, x + 20, y)); };
  if (a !== null && b !== null) { post(LEFT, a); post(RIGHT, b); } else for (const [x, side] of [[LEFT, -1], [RIGHT, 1]] as const) {
    out.push(stick(WOOD, 8, x, HIGH - 30, x, LOW + 30));
    for (let k = 1; k <= 5; k++) { const y = Math.round(levelY(k)); out.push(stick(WOOD, 8, x - 18, y, x + 18, y), stick(CHALK, 8, ...DIGITS[k]!.map((v, i) => (i % 2 ? y + v : x + side * 46 + v)))); }
  }
  if (wish === 'hoop') out.push(circle(LAMP, 14, SPOT.hoop.x, SPOT.hoop.y, SPOT.hoop.r));
  if (wish === 'bulb') { const { x, y } = SPOT.bulb; out.push(stick(LAMP, 8, x, 0, x, y - 74), circle(LAMP, 14, x, y - 40, 32)); for (let i = 130; i < 880; i += 76) out.push(stick(LAMP, 7, i, y, i + 38, y)); }
  if (wish === 'tea') { const { x, y } = SPOT.tea; out.push(stick(TEA, 14, x - 110, y - 22, x - 84, GROUND - 14, x + 84, GROUND - 14, x + 110, y - 22), circle(TEA, 12, x + 126, y + 22, 26), stick(LAMP, 10, x - 102, y, x + 102, y)); }
  return out;
}
const ASK: Record<Wish, string> = { loop: 'The park wants a loop', hoop: 'Go through the hoop', bulb: 'Go as high as the lamp', tea: 'Dip into the tea', hills: 'The park wants three hills' };
const RIDING: ControllerSpec = { kind: 'tap', label: 'HANG ON', icon: 'hand', press: 'hold', note: 'Let go to scream' };
const CLIMBING: ControllerSpec = { kind: 'tap', label: 'CLIMB', icon: 'up', press: 'mash', note: 'Tap to climb back in' };
const WAITING: ControllerSpec = { kind: 'tap', label: 'TOOT', icon: 'bell', title: 'Track is in', note: 'Hurry the others' };

export default defineLogic<State>({
  create(ctx) {
    const { rng, ids } = ctx, n = ids.length, rides = n <= THREE ? 3 : 2;
    const state: State = { ph: 'draw', at: 0, ride: 0, rides, order: rng.shuffle(ids), posts: [], done: [], lumps: {}, said: {}, pieces: [], blank: [], wishes: [], prog: 0, riders: rng.shuffle(ids).map((id) => ({ id, up: 0, out: 0, pull: 0 })), meter: 0, loud: [], lost: [], photo: null, end: null };
    const minds = new Map<Pid, Mind>(ids.map((id) => [id, { ride: 0, built: 0, extra: 0, lost: 0, falls: 0, paid: 0, loud: 0, loose: 0, phew: false, pulls: 0, drew: true, near: null, plan: null, calls: [], hold: null, lead: 0, tail: 0, tap: 0, shy: rng.range(0, 1) }])), mind = (id: Pid) => minds.get(id)!;
    const lines = new Map<Pid, number[] | null>();
    /** The heights the computer players have in mind where two pieces meet. */
    let meet: number[] = [], track: Track | null = null, value: number[] = [], closes = 0, boost = 1, speed = 0, rang = false, close = false, heard = 0, told = '', tootAt = 0, marks: { s: number; run: () => void }[] = [];
    const weight = () => (state.ride === rides - 1 ? 2 : 1), last = () => state.ride === rides - 1, free = () => rides === 3 && last();
    /** All screams that count, at full voice, in rider-seconds. */
    const whole = GOAL[n - 4]! * n * n * Array.from({ length: rides }, (_, r) => pace(n, r, rides) * (r === rides - 1 ? 2 : 1)).reduce((a, b) => a + b, 0); let full = whole;
    const go = (ph: State['ph']) => { state.ph = ph; state.at = ctx.time; };
    const points = (id: Pid) => { const m = mind(id); return Math.max(0, m.ride * 10 + m.built * 10 + m.extra - m.paid); }, pay = (id: Pid, v: number) => { const c = Math.min(v, points(id)); mind(id).paid += c; return Math.round(c); };
    const hud = () => { const scores = Object.fromEntries(ids.map((id) => [id, Math.round(points(id))])), key = Object.values(scores).join(); if (key !== told) { told = key; ctx.hud({ scores }); } };
    const fill = (v: number) => { heard += v; state.meter = Math.floor(Math.min(1, heard) * 1000) / 1000; if (state.meter > 0.88 && !close && last()) { close = true; ctx.sfx('sting_suspense', { vol: 0.6 }); } if (state.meter >= 1 && !rang) { rang = true; ctx.sfx('bell'); ctx.sfx('cheer_big'); ctx.emit('full'); ctx.buzz('all', 'win'); } };

    function draw() {
      go('draw');
      Object.assign(state, { done: [], lumps: {}, said: {}, pieces: [], blank: [], wishes: [], prog: 0, photo: null, loud: ids.map(() => 0), lost: ids.map(() => 0) });
      lines.clear(); track = null; told = '';
      if (state.ride) {
        // New neighbours, and whoever sat at the back sits in front.
        state.order = rng.shuffle(ids);
        state.riders = state.ride === 1 ? [...state.riders].reverse() : rng.shuffle(state.riders);
      }
      state.riders = state.riders.map(({ id }) => ({ id, up: 0, out: 0, pull: 0 }));
      meet = [];
      for (let k = 0; k <= n; k++) { const was = meet[k - 1]; let h = 0; do h = rng.int(1, 5); while (was !== undefined && Math.abs(h - was) < (free() ? 0 : 1)); meet.push(h); }
      state.posts = free() ? [] : meet.map((k) => Math.round(levelY(k) + rng.range(-25, 25)));
      if (state.ride === 1) { const list = [...rng.shuffle(WISHES), ...rng.shuffle(WISHES)]; state.wishes = state.order.map((_, k) => ({ w: list[k]!, ok: 0 })); }
      const sec = (ctx.practice ? TRY : DRAW[state.ride]!) * ctx.patience; closes = ctx.time + sec;
      for (const id of ids) { ask(id); const m = mind(id); m.plan = null; m.calls = []; }
      ctx.hud({ label: `Ride ${state.ride + 1}/${rides}`, timer: Math.ceil(sec) }); hud();
      if (state.ride) ctx.sfx('sting_reveal', { vol: 0.5 });
    }
    function ask(id: Pid) {
      const k = state.order.indexOf(id), wish = state.wishes[k]?.w ?? null, name = (i: number) => ctx.player(state.order[i]!).name.toUpperCase();
      const prompt = wish ? ASK[wish] : free() ? (k ? `${name(k - 1)}, then you${k < n - 1 ? `, then ${name(k + 1)}` : ''}` : `You start, then ${name(1)}`) : 'Draw track from post to post';
      ctx.control(id, { kind: 'draw', prompt, ...(free() ? { note: 'No posts! Agree how high you meet.' } : {}), colors: [ctx.player(id).color], under: sheet(free() ? null : state.posts[k]!, free() ? null : state.posts[k + 1]!, wish), maxStrokes: 40, endsAt: closes, key: `r${state.ride}` });
    }

    /** Pencils down. Every scribble becomes rails, and the sheets come off. */
    function unveil() {
      for (const id of ids) mind(id).drew = !!lines.get(id);
      const open = free(), show = reveal(n, state.ride);
      state.pieces = state.order.map((id, k) => {
        const p = lines.get(id); if (p) return p;
        state.blank.push(k);
        // A plank from wherever the one before ends to wherever the next one begins.
        const a = state.posts[k] ?? lines.get(state.order[k - 1]!)?.slice(-1)[0] ?? levelY(2), b = state.posts[k + 1] ?? lines.get(state.order[k + 1]!)?.[1] ?? a;
        return Array.from({ length: 18 }, (_, i) => [Math.round(LEFT + (i / 17) * WIDE), Math.round(lerp(a, b, i / 17))]).flat();
      });
      // A plank gives nobody a reason to scream, so the bell hangs lower for the others. Not so low that nobody has to build.
      full = Math.max(whole * 0.35, full - GOAL[n - 4]! * n * pace(n, state.ride, rides) * weight() * state.blank.length * 0.9);
      track = build(state.pieces, state.blank, open, pace(n, state.ride, rides), n); value = worth(track, n);
      state.wishes = state.wishes.map(({ w }, k) => ({ w, ok: !state.blank.includes(k) && granted(w, state.pieces[k]!) ? 1 : 0 }));
      state.pieces = state.pieces.map(pack); state.said = {}; state.prog = track.start; boost = 1; speed = 0;
      go('show'); ctx.hud({ timer: null });
      ctx.control('all', { kind: 'info', title: 'Pencils down', body: 'Look what you have done.', tone: 'calm' });
      const t = track, how = state.order.map((_, k) => grade(wild(t, k, pace(n, state.ride, rides))));
      state.order.forEach((_, k) => ctx.after(show.first + k * show.each, () => { ctx.sfx('whoosh', { vol: 0.5, rate: 1 + k * 0.04 }); ctx.emit('off', { k }); if (state.blank.includes(k)) ctx.sfx('aww', { vol: 0.5 }); else if (how[k]! > 2) ctx.sfx('gasp', { vol: 0.6 }); else if (!how[k]) ctx.sfx('snore', { vol: 0.5 }); else ctx.sfx('wood', { vol: 0.4 }); }));
      ctx.after(show.join, () => { ctx.sfx('slide', { vol: 0.5 }); });
      ctx.after(show.join + 0.5, () => { ctx.sfx('place'); ctx.sfx('ooh', { vol: 0.5 }); });
      ctx.after(show.dive, () => { ctx.sfx('whoosh_big', { vol: 0.5 }); ctx.control('all', { ...RIDING }); });
      ctx.after(show.done, depart);

      const mid = (k: number) => {
        const w = state.wishes[k]!.w, p = w === 'hoop' || w === 'tea' ? SPOT[w] : null, a = t.from[k]!, b = t.to[k]!; if (!p && w !== 'bulb') return lerp(a, b, 0.7);
        let best = a, d = Infinity; for (let s = a; s <= b; s += 8) { const q = at(t, s), e = p ? Math.hypot(q.x - t.left[k]! - p.x, q.y - p.y) : q.y; if (e < d) { d = e; best = s; } }
        return best;
      };
      marks = [
        ...state.wishes.flatMap((w, k) => (w.ok ? [{ s: mid(k), run: () => { mind(state.order[k]!).extra += WISH.points * weight(); fill(WISH.meter / n); ctx.emit('wish', { k, w: w.w }); ctx.sfx(w.w === 'tea' ? 'splash' : w.w === 'bulb' ? 'ding' : w.w === 'hoop' ? 'pop' : 'bonus'); ctx.sfx('sparkle', { vol: 0.6 }); ctx.buzz(state.order[k]!, 'win'); } }] : [])),
        ...t.joints.map((j, k) => ({ s: j.from, run: () => { if (j.fits) { for (const i of [k, k + 1]) mind(state.order[i]!).extra += SEAM.points; fill(SEAM.meter / n); ctx.sfx('correct', { vol: 0.7 }); } else { ctx.sfx('spring'); ctx.sfx('gasp', { vol: 0.5 }); } ctx.emit('seam', { k, fits: j.fits }); } })),
        ...state.order.map((_, k) => ({ s: t.from[k]!, run: () => { ctx.emit('enter', { k }); ctx.sfx('stamp', { vol: 0.3 }); } })),
        { s: t.photo, run: snap },
      ].sort((a, b) => a.s - b.s);
    }

    /** Every funfair sells you this picture. */
    function snap() {
      const k = sampleAt(track!, track!.who, carAt(state.prog, n >> 1, n));
      state.photo = { k: Math.max(0, k), who: state.riders.map((r) => [r.id, r.out ? 2 : r.up]) };
      ctx.sfx('camera'); ctx.emit('photo');
    }

    function depart() {
      go('ride'); ctx.sfx('whistle', { vol: 0.5 }); ctx.sfx('engine', { vol: 0.35 });
    }

    /** Out of the seat and onto the scarf, flapping behind the last car. */
    function eject(r: Rider, k: number) {
      const m = mind(r.id); r.out = ctx.time; r.up = 0; r.pull = 0; m.pulls = 0; m.tap = 0; m.falls++; m.loose = 0; const cost = pay(r.id, OOPS * weight());
      if (k < 0) { r.croc = 1; ctx.sfx('eat', { vol: 0.7 }); }
      if (k >= 0) { state.lost[k]!++; mind(state.order[k]!).lost++; pay(state.order[k]!, LOST * weight()); }
      state.riders = [...state.riders]; state.lost = [...state.lost];
      ctx.control(r.id, CLIMBING); ctx.buzz(r.id, 'lose'); ctx.sfx('boing', { vol: 0.7, rate: rng.range(0.9, 1.15) }); ctx.sfx('fall_scream', { vol: 0.5, rate: rng.range(0.9, 1.3) });
      ctx.emit('out', { id: r.id, k, cost }); hud();
    }

    function riding(dt: number) {
      const t = track!, seated = state.riders.filter((r) => !r.out), arms = state.riders.filter((r) => r.up).length / n;
      boost = damp(boost, 0.9 + 0.28 * arms, 3, dt);
      const s = state.prog, leave = clamp01((ctx.time - state.at) / 1.1);
      speed = drive(t, s, n) * boost * (0.1 + 0.9 * leave);
      state.prog = Math.round((s + speed * dt) * 10) / 10;
      while (marks.length && marks[0]!.s <= state.prog) marks.shift()!.run();
      const chorus = 0.8 + 0.4 * arms, w = weight(); let loud = 0, moved = false;
      state.riders.forEach((r, i) => {
        const m = mind(r.id), pad = ctx.pad(r.id), sc = carAt(state.prog, i, n);
        if (r.out) {
          m.pulls += pad.taps; const away = ctx.time - r.out, pull = Math.round(clamp01(Math.min(away / FLAP, away / RESCUE + m.pulls / PULLS)) * 20) / 20;
          if (pull !== r.pull) { r.pull = pull; moved = true; if (pad.taps) ctx.sfx('climb', { vol: 0.25 }); }
          if (pull >= 1 && !t.holds.some((h) => sc > h.warn - 60 && sc < h.to)) { r.out = 0; r.pull = 0; delete r.croc; moved = true; ctx.control(r.id, RIDING); ctx.sfx('zip', { vol: 0.5 }); ctx.sfx('pop', { vol: 0.4 }); ctx.buzz(r.id, 'tick'); ctx.emit('back', { id: r.id }); }
          return;
        }
        const up = pad.a ? 0 : 1, near = t.holds.find((h) => sc >= h.warn && sc <= h.to), spot = near && sc >= near.from ? near : null, k = sampleAt(t, t.who, sc);
        // White rail under your own car: the phone gives a nudge.
        if (near && near !== m.near) { m.near = near; m.loose = 0; ctx.buzz(r.id, 'tick'); }
        if (up !== r.up) { r.up = up; moved = true; if (up) ctx.sfx('whoosh', { vol: 0.12, rate: 1.6 }); else ctx.sfx('clank', { vol: 0.14, rate: 1.5 }); }
        if (spot && up) { m.loose += dt; if (m.loose > SLACK) { eject(r, spot.piece); moved = true; return; } } else if (spot && m.loose > 0.07 && !m.phew) { m.phew = true; ctx.emit('phew', { id: r.id }); } else if (!spot) { m.loose = 0; m.phew = false; }
        if (!up) return;
        const u = sampleAt(t, t.thrill, sc) * chorus * dt; if (u <= 0) return;
        loud += u; m.ride += u * w * value[i]!;
        if (k >= 0) { state.loud[k]! += u * 10; const b = mind(state.order[k]!); b.loud += u * 10; if (state.order[k] !== r.id) b.built += u * w; }
      });
      if (loud) fill((loud * w) / full);
      if (moved) state.riders = state.riders.map((r) => ({ ...r }));
      // Somebody always screams, never all at once.
      if (loud / dt > seated.length * 0.45 && ctx.time > tootAt) { tootAt = ctx.time + rng.range(0.55, 0.95); ctx.sfx(rng.pick(['fall_scream', 'cheer', 'ooh'] as const), { vol: 0.28 + 0.2 * arms, rate: rng.range(0.95, 1.35) }); }
      if (state.prog >= t.stop - 1) arrive();
    }

    function arrive() {
      for (const r of state.riders) { r.up = 0; r.out = 0; r.pull = 0; delete r.croc; }
      state.riders = state.riders.map((r) => ({ ...r })); hud();
      if (last()) { end(); return; }
      go('home'); ctx.sfx('fanfare_small', { vol: 0.6 });
      ctx.control('all', { kind: 'info', title: 'Home again', body: 'Same again, only worse.', tone: 'calm' });
      ctx.after(HOME, () => { state.ride++; draw(); });
    }

    function result(): GameResult {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const id of ids) { const m = mind(id); scores[id] = Math.round(points(id) * 100) / 100; const p = Math.round(points(id)); display[id] = `${p} scream${p === 1 ? '' : 's'}`; stats[id] = { falls: m.falls, hits: m.lost, correct: Math.round(m.loud) }; }
      return { scores, display, stats, success: state.meter >= 1, unit: 'screams' };
    }
    function end() {
      go('end');
      // Feared is whoever emptied the most seats; if nobody flew, whoever was screamed at most.
      const fear = (id: Pid) => mind(id).lost * 1000 + mind(id).loud, feared = ids.reduce((a, b) => (fear(b) > fear(a) ? b : a)), ok = state.meter >= 1;
      ctx.control('all', { kind: 'info', title: ok ? 'You rang the bell' : 'Last stop', body: 'Please leave the train.', tone: ok ? 'good' : 'calm' });
      state.end = { ok, feared, lost: mind(feared).lost, loud: Math.round(mind(feared).loud) };
      ctx.sfx(ok ? 'fanfare_big' : 'fanfare_lose', { vol: 0.8 }); if (!ok) ctx.sfx('aww');
      ctx.finish(result(), { outro: 8, banner: ok ? 'Full scream ahead!' : `${Math.floor(state.meter * 100)}% screamed` });
      // Only now: finish() drops every timer there is.
      if (ok) ctx.after(0.5, () => ctx.sfx('cheer_big'));
      ctx.after(FEARED, () => { ctx.sfx('sting_reveal', { vol: 0.6 }); ctx.sfx('applause', { vol: 0.6 }); });
    }

    draw();

    return {
      state,
      tick(dt) {
        if (ctx.finished) return;
        if (state.ph === 'draw') {
          ctx.hud({ timer: Math.max(0, Math.ceil(closes - ctx.time)) });
          // Whoever left the last sheet empty is not waited for that long again. With a new deadline the phone still hands over what is on the paper.
          if (ctx.time > state.at + SOON && ctx.time < closes - HURRY && lines.size && ids.every((id) => lines.has(id) || !mind(id).drew)) { closes = ctx.time + HURRY; for (const id of ids) if (!lines.has(id)) ask(id); }
          if (ctx.time > closes + GRACE || (lines.size === n && ctx.time > state.at + 2)) unveil();
          else for (const id of state.done) if (ctx.pad(id).aDown && ctx.time > tootAt) { tootAt = ctx.time + 0.35; ctx.sfx('horn', { vol: 0.22, rate: 1.2 + ctx.player(id).slot * 0.09 }); ctx.emit('toot', { id }); }
        } else if (state.ph === 'ride') { riding(dt); const tick = Math.round(ctx.time * 60); if (tick % 20 === 0) state.loud = [...state.loud]; /* Every change makes the number jump, so not more than one a second. */ if (tick % 60 === 0) hud(); }
      },
      onAction(id, a) {
        if (a.k !== 'draw' || state.ph !== 'draw' || lines.has(id)) return;
        const k = state.order.indexOf(id);
        const p = lay(a.v.map((s) => s.p), state.posts[k] ?? null, state.posts[k + 1] ?? null), sec = pace(n, state.ride, rides);
        lines.set(id, p); if (p) state.lumps = { ...state.lumps, [id]: { d: drape(p), w: grade(wild(build([p], [], false, sec, n), 0, sec)) } };
        state.done = [...state.done, id]; ctx.sfx('answer_lock', { vol: 0.5 }); ctx.emit('sent', { id }); ctx.control(id, WAITING);
      },
      bot(id, pad, dt) {
        const m = mind(id), skill = ctx.skill(id);
        pad.a = false;
        if (state.ph === 'draw') {
          const k = state.order.indexOf(id);
          if (!m.plan) {
            // A human neighbour who is done has said how high, surely.
            const real = (i: number, side: 'end' | 'start') => { const p = lines.get(state.order[i]!); return p && !ctx.isBot(state.order[i]!) ? (side === 'end' ? p[p.length - 1]! : p[1]!) : null; };
            const miss = () => (rng.chance(0.16 * (1.4 - skill)) ? rng.sign() * 165 : rng.gauss() * (12 + 26 * (1 - skill)));
            const a = state.posts[k] ?? clamp((k ? real(k - 1, 'end') : null) ?? levelY(meet[k]!) + miss(), HIGH - 30, LOW + 15), b = state.posts[k + 1] ?? clamp((k < n - 1 ? real(k + 1, 'start') : null) ?? levelY(meet[k + 1]!) + miss(), HIGH - 30, LOW + 15);
            const wish = state.wishes[k]?.w, p = doodle(rng, a, b, skill, wish && rng.chance(0.55 + skill * 0.4) ? wish : null);
            m.plan = { at: ctx.time + Math.min((closes - ctx.time) * 0.94, penTime(p, rng) * (ctx.practice ? 0.75 : 1) + (free() ? 2 : 0)), p };
            if (free()) { const from = ctx.time; m.calls = [...(k && !ctx.isBot(state.order[k - 1]!) ? [{ at: from + rng.range(2.8, 3.8), text: `I start at ${meet[k]}!` }] : []), ...(k < n - 1 ? [{ at: from + rng.range(4, 6.5), text: `I end at ${meet[k + 1]}!` }] : [])]; }
          }
          if (m.calls.length && ctx.time > m.calls[0]!.at) state.said = { ...state.said, [id]: m.calls.shift()!.text };
          if (!lines.has(id) && ctx.time >= m.plan.at) pad.act({ k: 'draw', v: [{ c: ctx.player(id).color, w: 20, p: m.plan.p }] });
          else if (lines.has(id) && (m.tap -= dt) <= 0) { m.tap = rng.range(2, 6); if (rng.chance(0.3)) pad.tapA(); }
          return;
        }
        if (state.ph !== 'ride' || !track) return;
        const i = state.riders.findIndex((r) => r.id === id), r = state.riders[i]!, s = carAt(state.prog, i, n);
        if (r.out) { m.tap -= dt; if (m.tap <= 0 && ctx.time > r.out + 0.5) { m.tap = rng.range(0.16, 0.32); pad.tapA(); } return; }
        const next = track.holds.find((h) => h.to > s - 20) ?? null;
        if (next !== m.hold) {
          // How early this one grabs the bar. Late is negative, and now and then somebody is busy screaming.
          m.hold = next; m.lead = rng.chance(0.05 + 0.2 * (1 - skill)) ? -rng.range(0.15, 0.7) : 0.16 + rng.range(0, 0.5) * (1.3 - skill); m.tail = rng.range(0.05, 0.35);
        }
        const v = Math.max(200, speed);
        // The timid ones keep their hands on the bar where it gets really steep.
        const scared = m.shy > 0.75 && sampleAt(track, track.thrill, s + 60) > 0.72 && !ctx.finished;
        pad.a = scared || (!!next && s > next.from - m.lead * v && s < next.to + m.tail * v * 0.2);
      },
      timeout: result,
    };
  },
});
