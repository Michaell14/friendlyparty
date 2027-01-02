import { defineLogic, type ControllerSpec, type GameResult, type Pid } from '@/shared/types';
import { approach, clamp, damp, stick } from '@/shared/math';
import { BRIM, CLOSE, DOWN, GUST, GUST_WARN, HATCH, isMelon, LEAN, LOOK, offset, OPEN, PLACES, STAMP, storeys, TOP_SHIFT, WARN, type Kind } from './course';

/** One storey of a coat: who it is (a player, or a melon) and how far this one leans, -1 left to 1 right. */
export interface Storey { id: Pid; x: number }
export interface Coat {
  id: 0 | 1;
  /** Place in the queue, 1 is at the window. */
  prog: number;
  /** How far the whole coat leans. Beyond 1 or -1 it goes down. */
  rad: number;
  st: 'up' | 'down';
  /** Game time of the last fall. */
  at: number;
  /** Buttons left. */
  btn: number;
  /** 0 to 10: how straight and together they stand, which is how fast they walk. */
  pace: number;
  /** From the legs to the hat. */
  who: Storey[];
}
/** Something on its way to one storey. `dir` is the way it moves: 1 comes from the left. */
export interface Trouble { id: number; c: 0 | 1; k: number; kind: Kind; dir: 1 | -1; at: number; warn: number; st: 'near' | 'miss' | 'hit' }
export interface State {
  coats: [Coat, Coat];
  trouble: Trouble[];
  /** open = the fans are closed and a new film is put up, queue = the race, stamp = a coat is at the window. */
  film: { n: number; title: number; ph: 'open' | 'queue' | 'stamp'; at: number; first: -1 | 0 | 1; late: boolean };
  /** `dir` 1 blows towards the window, -1 away from it. */
  gust: { at: number; dir: 1 | -1 } | null;
  /** Both coats hold each other up. */
  touch: boolean;
  won: [number, number];
}

interface Body {
  id: Pid; c: 0 | 1;
  /** What the phone says. */
  want: number;
  /** Out of the way in time, and held the coat while somebody else was. `help`: seconds of leaning against the tilt, which settles ties. */
  dodges: number; saves: number; help: number;
  /** Bots: how late they see things, what they make of an arrow, and what their hand does. */
  lag: number; plan: number; go: number; to: number; drift: number; eager: number; push: number;
}
interface Crew {
  i: 0 | 1; v: number; calm: number; straight: number; falls: number; steady: number; turned: boolean; teeter: number;
  /** Where in the wobble this coat is. Each has its own, so that they do not go down hand in hand. */
  sway: number;
  /** Seconds since the last fall, or since the bell. */
  proud: number;
  lean: number[]; seen: { rad: number; v: number }[];
}

/** Seconds each film runs at most, steps a minute at best, and how nervous the coat is. */
const CLOCK = [21, 22, 23], WALK = [0.66, 0.62, 0.6], TIP = [1.9, 2.05, 2.2], WOBBLE = [0.34, 0.4, 0.44], EVERY = [4, 3.9, 3.8], TWICE = [0, 0.5, 0.75];
/** Damping of the whole coat, pull of everybody leaning as far as they can, and how much more the lower ones count. */
const DRAG = 2.25, PULL = 3.3, CARRY = 0.22;
/** Every fall makes the coat a little steadier until the film is over: a bad start must not become a bad evening. */
const STEADY = 0.45;
/** In the first films every second without one makes it shakier: good people are not to stroll to the window. So does a fourth storey, which has one more to hold it. */
const PROUD = [0.07, 0.02, 0], FOURTH = 0.5;
/** How fast a body follows the phone, how far out of the way is far enough, and what a hit does. */
const FOLLOW = 9, CLEAR = 0.42, SHOVE = 1.8;
/** What comes for both coats reaches the second one this much later. */
const BEHIND = 0.6;
const BUTTONS = 3, LOST = 2, CALM = 1.4;
/** Whoever is behind walks faster by this much for every place, up to three: one fall is not the end of a film. */
const HURRY = 0.15;
/** How hard two hats push each other away, per pixel. */
const PUSH = 0.07;

/** After the last look: the stamp falls, the counter opens, and the hall has understood. */
const ACTS = [CLOSE, HATCH, HATCH + 0.9];

const NAMES: Record<number, string[]> = { 3: ['the legs', 'the belly', 'the hat'], 4: ['the legs', 'the belly', 'the chest', 'the hat'] };

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, K = storeys(ctx.teams), side = (c: 0 | 1) => (c ? -1 : 1);
    const coat = (c: 0 | 1): Coat => {
      const ids = rng.shuffle(ctx.teams[c]!);
      // The melons start in the middle: legs and hat are for people.
      while (ids.length < K) ids.splice(1, 0, `~${c}${ids.length}`);
      return { id: c, prog: PLACES, rad: 0, st: 'up', at: -9, btn: BUTTONS, pace: 0, who: ids.map((id) => ({ id, x: 0 })) };
    };
    const state: State = { coats: [coat(0), coat(1)], trouble: [], film: { n: 0, title: rng.int(0, 2), ph: 'open', at: 0, first: -1, late: false }, gust: null, touch: false, won: [0, 0] };
    const crews = ([0, 1] as const).map((i): Crew => ({ i, v: 0, calm: 0, straight: 0, falls: 0, steady: 0, turned: false, teeter: 0, sway: rng.range(0, 90), proud: 0, lean: Array(K).fill(0), seen: [] }));
    const bodies = new Map<Pid, Body>();
    for (const c of state.coats) for (const w of c.who) {
      const s = isMelon(w.id) ? 0.5 : ctx.skill(w.id);
      bodies.set(w.id, { id: w.id, c: c.id, want: 0, dodges: 0, saves: 0, help: 0, lag: 0.36 + (1 - s) * rng.range(0.1, 0.5), plan: -1, go: 0, to: 0, drift: rng.range(0, 9), eager: rng.next(), push: 0 });
    }
    const weights = Array.from({ length: K }, (_, k) => 1 + CARRY * (K - 1 - k)), total = weights.reduce((a, b) => a + b, 0);
    const other = (c: 0 | 1) => state.coats[c ? 0 : 1];
    const members = (c: 0 | 1) => ctx.teams[c]!;
    let lead: 0 | 1 = rng.chance(0.5) ? 0 : 1, serial = 0, waveAt = 0, gustAt = 0, bag: number[] = [], final = false, apart = -9, act = 0;

    const spec = (k: number, note?: string): ControllerSpec => ({ kind: 'tilt', axis: 'x', label: 'Lean', title: `You are ${NAMES[K]![k]}`, note });
    const show = (c: Coat, note?: string) => c.who.forEach((w, k) => { if (!isMelon(w.id)) ctx.control(w.id, spec(k, note)); });
    for (const c of state.coats) show(c, 'Arrow at you? Lean away');

    /** One number everywhere: getting out of the way and holding the others count the same. */
    const points = (b: Body) => b.dodges + b.saves;
    const hud = () => ctx.hud({ teamScores: [...state.won], label: `Film ${state.film.n + 1} of 3`, scores: Object.fromEntries(ctx.ids.map((id) => [id, points(bodies.get(id)!)])) });
    hud();

    /* ------------------------------------------------ films */

    function open(n: number) {
      state.film = { n, title: rng.int(0, 2), ph: 'open', at: ctx.time, first: -1, late: false };
      state.trouble = []; state.gust = null; state.touch = false;
      for (const c of state.coats) {
        const crew = crews[c.id]!;
        // Whoever is behind is let in front by two places.
        Object.assign(c, { prog: state.won[c.id] < state.won[c.id ? 0 : 1] ? PLACES - 2 : PLACES, rad: 0, st: 'up', at: -9, btn: BUTTONS, pace: 0 });
        Object.assign(crew, { v: 0, calm: 0, straight: 0, steady: 0, teeter: 0, sway: rng.range(0, 90), proud: 0, seen: [] });
        crew.lean.fill(0);
        if (n) { turn(c); show(c); }
      }
      if (n) ctx.sfx('whoosh_big', { vol: 0.5 });
      hud();
    }
    /** The legs climb to the top and everybody else goes one down, so that everybody gets to be everything. */
    function turn(c: Coat) { c.who = [...c.who.slice(1), c.who[0]!].map((w) => ({ id: w.id, x: 0 })); for (const w of c.who) bodies.get(w.id)!.plan = -1; }

    function queue() {
      state.film = { ...state.film, ph: 'queue', at: ctx.time };
      for (const c of crews) c.calm = 1;
      waveAt = ctx.time + 2; gustAt = ctx.time + 4; bag = [];
      ctx.sfx('bell', { vol: 0.6 });
    }

    /** A coat is at the window, or the film begins and whoever is further ahead is waved through. */
    function arrive(c: Coat, late: boolean) {
      const o = other(c.id);
      state.film = { ...state.film, ph: 'stamp', at: ctx.time, first: c.id, late };
      state.won = c.id ? [state.won[0], state.won[1] + 1] : [state.won[0] + 1, state.won[1]];
      state.trouble = []; state.gust = null; state.touch = false;
      final = state.won[c.id] === 2 || state.film.n === 2;
      const gap = Math.round((o.prog - c.prog) * 10) / 10;
      ctx.emit('arrive', { c: c.id, late, gap }); ctx.hud({ timer: null }); hud();
      ctx.sfx('bell', { rate: 1.2 }); if (gap < 0.6 || late) ctx.sfx('gasp', { vol: 0.6 });
      ctx.after(0.5, () => ctx.sfx('sting_suspense', { vol: 0.6 }));
      if (final) ctx.after(LOOK, end);
      else {
        ctx.after(LOOK, () => { ctx.sfx('stamp'); ctx.sfx('cheer', { vol: 0.7 }); ctx.buzz(members(c.id), 'win'); ctx.emit('stamp', { c: c.id }); });
        ctx.after(STAMP, () => open(state.film.n + 1));
      }
    }

    function result(): GameResult {
      const [a, b] = state.coats, winner = state.won[0] !== state.won[1] ? (state.won[0] > state.won[1] ? 0 : 1) : ahead(a, b).id;
      const list = ctx.ids.map((id) => bodies.get(id)!);
      return {
        winner,
        scores: Object.fromEntries(list.map((q) => [q.id, points(q) + Math.round(Math.min(0.99, q.help / 60) * 1000) / 1000])),
        display: Object.fromEntries(list.map((q) => [q.id, points(q) === 1 ? '1 save' : `${points(q)} saves`])),
        stats: Object.fromEntries(list.map((q) => [q.id, { falls: crews[q.c]!.falls }])),
      };
    }
    function end() {
      const r = result();
      ctx.sfx('pop'); ctx.sfx('zip', { vol: 0.7 }); ctx.buzz(members(r.winner as 0 | 1), 'win');
      ctx.finish(r, { outro: 6.9, banner: '' });
    }

    /** Further ahead. Level to the hair: more buttons, fewer falls, and then the cashier's coin. */
    function ahead(a: Coat, b: Coat): Coat {
      const d = a.prog - b.prog || b.btn - a.btn || crews[a.id]!.falls - crews[b.id]!.falls || rng.next() - 0.5;
      return d < 0 ? a : b;
    }

    /* ------------------------------------------------ trouble */

    function send(c: 0 | 1, k: number, kind: Kind, dir: 1 | -1, warn: number) {
      state.trouble = [...state.trouble.filter((q) => q.st === 'near' || q.at > ctx.time - 1.2), { id: serial++, c, k, kind, dir, at: Math.round((ctx.time + warn) * 100) / 100, warn, st: 'near' }];
      const id = state.coats[c].who[k]!.id, b = bodies.get(id)!;
      ctx.buzz(id, 'tick');
      // What this one makes of it: most lean away in time, some look up too late, a few lean right into it.
      const s = isMelon(id) ? 0.5 : ctx.skill(id);
      b.plan = serial - 1; b.go = ctx.time + (isMelon(id) ? rng.range(0.15, 0.95) : rng.range(0.3, 0.9) + (1 - s) * rng.range(0.2, 1.1)); b.to = dir * (rng.chance((1 - s) * 0.2) ? -0.7 : 1) * rng.range(0.6, 1);
    }

    /** The same storey and the same side for both coats, one shortly after the other, from the middle only while there is room between them and the window. Only the pigeon is alone, and visits whoever is further ahead first. */
    function wave() {
      if (state.coats.every((c) => c.st !== 'up')) { waveAt = ctx.time + 0.8; return; }
      const n = state.film.n, warn = WARN[n]!, first = draw(), room = Math.min(...state.coats.map((c) => offset(n, c.prog))) > 385;
      const go = (k: number, later: number) => {
        const kind: Kind = k === 0 ? 'dog' : k === K - 1 ? (rng.chance(0.65) ? 'pigeon' : 'ladder') : rng.pick(['tray', 'brolly', 'ladder'] as const), inner = room && k < K - 1 && rng.chance(0.5);
        if (kind === 'pigeon') {
          const c = ahead(...state.coats), to = c.st === 'up' ? c.id : other(c.id).id;
          send(to, k, kind, side(to) as 1 | -1, warn + 0.2);
          ctx.sfx('flap', { vol: 0.6 });
          return;
        }
        // One after the other, and next time the other way round: both at once would also fall at once, and nobody can watch two falls.
        for (const c of [lead, lead ? 0 : 1] as const) ctx.after(later + (c === lead ? 0 : BEHIND), () => {
          if (state.film.ph !== 'queue' || state.film.n !== n || state.coats[c].st !== 'up') return;
          send(c, k, kind, (side(c) * (inner ? -1 : 1)) as 1 | -1, warn);
          ctx.sfx(kind === 'dog' ? 'dog' : kind === 'tray' ? 'ding' : kind === 'brolly' ? 'zip' : 'step', { vol: c === lead ? 0.55 : 0.35 });
        });
      };
      lead = lead ? 0 : 1;
      go(first, 0);
      if (rng.chance(TWICE[n]!)) go(draw(first), rng.range(0.25, 0.7));
      waveAt = ctx.time + EVERY[n]! * rng.range(0.88, 1.12);
    }
    /** Every storey comes up equally often. */
    function draw(not = -1): number {
      if (!bag.some((k) => k !== not)) bag.push(...rng.shuffle(Array.from({ length: K }, (_, k) => k)));
      return bag.splice(bag.findIndex((k) => k !== not), 1)[0]!;
    }

    /** It is there. Out of the way, or not? */
    function judge(q: Trouble) {
      const c = state.coats[q.c], w = c.who[q.k]!, b = bodies.get(w.id)!, crew = crews[q.c]!;
      if (c.st !== 'up') { q.st = 'miss'; return; }
      if ((w.x + c.rad * 0.55 * ((q.k + 0.5) / K)) * q.dir >= CLEAR) {
        q.st = 'miss'; b.dodges++;
        // Whoever held against it has earned something, too.
        for (const o of c.who) if (o !== w && o.x * q.dir < -0.12) bodies.get(o.id)!.saves++;
        ctx.sfx('whoosh', { vol: 0.5, rate: 1.2 }); ctx.buzz(w.id, 'tick'); ctx.emit('dodge', { c: q.c, k: q.k, dir: q.dir, kind: q.kind });
        const o = other(q.c);
        if (q.kind === 'pigeon' && q.dir === side(q.c) && o.st === 'up') { send(o.id, K - 1, 'pigeon', q.dir, 1.5); ctx.sfx('flap', { vol: 0.6 }); }
      } else {
        q.st = 'hit';
        crew.v += q.dir * SHOVE * (0.75 + (0.5 * q.k) / (K - 1));
        const popped = c.btn > 0;
        let lost = 0; if (popped) c.btn--; else lost = lose(c, 1);
        ctx.sfx(q.kind === 'tray' ? 'clank' : q.kind === 'dog' ? 'dog' : 'bonk', { vol: 0.8 }); ctx.sfx(popped ? 'pop' : 'aww', { vol: 0.6 });
        ctx.buzz(w.id, 'hit'); ctx.emit('hit', { c: q.c, k: q.k, dir: q.dir, kind: q.kind, popped, lost });
      }
      hud();
    }
    /** Back in the queue. Says how many places that was. */
    function lose(c: Coat, n: number): number { const to = Math.min(PLACES, c.prog + n), lost = Math.round(to - c.prog); c.prog = to; return lost; }

    /* ------------------------------------------------ standing and falling */

    function fall(c: Coat) {
      const crew = crews[c.id]!, dir = Math.sign(c.rad), helped = ctx.time - apart < 1.6 && dir === side(c.id);
      c.st = 'down'; c.at = ctx.time; c.pace = 0; crew.falls++; crew.turned = false; crew.steady = Math.min(1.35, crew.steady + STEADY); crew.teeter = 0; crew.straight = 0;
      const lost = lose(c, LOST);
      state.trouble = state.trouble.filter((q) => q.c !== c.id || q.st !== 'near');
      ctx.sfx('fall_scream', { rate: 0.8, vol: 0.7 }); ctx.sfx('gasp', { vol: 0.5 });
      ctx.after(0.85, () => { ctx.sfx('thud'); ctx.sfx('laugh', { vol: 0.5 }); }); ctx.after(DOWN - 0.75, () => ctx.sfx('zip', { vol: 0.6 }));
      ctx.buzz(members(c.id), 'lose'); ctx.emit('fall', { c: c.id, dir, helped, lost });
    }

    /** On the floor: everybody climbs back in, in a new order, and off it goes again. */
    function rise(c: Coat) {
      const crew = crews[c.id]!, u = ctx.time - c.at;
      if (!crew.turned && u > DOWN * 0.55) { crew.turned = true; turn(c); if (!ctx.finished) show(c); }
      if (u > DOWN) { c.st = 'up'; c.rad = 0; Object.assign(crew, { v: 0, calm: CALM, proud: 0, seen: [] }); crew.lean.fill(0); }
    }

    function stand(c: Coat, dt: number, wind: number, shove: number) {
      const crew = crews[c.id]!, n = state.film.n, t = ctx.time, race = state.film.ph === 'queue';
      let sum = 0, all = 0;
      c.who.forEach((w, k) => {
        const b = bodies.get(w.id)!;
        crew.lean[k] = damp(crew.lean[k]!, b.want, FOLLOW, dt);
        w.x = Math.round(crew.lean[k]! * 200) / 200;
        sum += weights[k]! * crew.lean[k]!; all += Math.abs(crew.lean[k]!);
      });
      const lean = sum / total;
      if (!race) {
        // Before the bell and at the window nothing can happen: the coat follows the phones and always comes back.
        crew.v += (PULL * 0.7 * lean - 6 * c.rad - 4 * crew.v) * dt;
        c.rad = Math.round((c.rad + crew.v * dt) * 2000) / 2000;
        return;
      }
      crew.calm = Math.max(0, crew.calm - dt); crew.proud += dt;
      if (Math.abs(c.rad) > 0.12) c.who.forEach((w, k) => { bodies.get(w.id)!.help += Math.max(0, -crew.lean[k]! * Math.sign(c.rad)) * dt; });
      const q = t + crew.sway, shake = (Math.sin(q * 0.83) + Math.sin(q * 1.47 + 1.3) + Math.sin(q * 2.31 + 4) * 0.7) * WOBBLE[n]!, easy = crew.calm > 0 ? 0.25 : 1;
      crew.v += ((TIP[n]! + (K - 3) * FOURTH + crew.proud * PROUD[n]!) * c.rad * easy + PULL * lean + (shake + wind * side(c.id)) * easy + shove * side(c.id) - (DRAG + crew.steady + (1 - easy) * 2.5) * crew.v) * dt;
      const rad = c.rad = Math.round((c.rad + crew.v * dt) * 2000) / 2000;

      const level = Math.abs(rad);
      if (level > 1) { fall(c); return; }
      if (level > 0.62 && !crew.teeter) { crew.teeter = Math.sign(rad); ctx.sfx('wood', { vol: 0.4, rate: 0.6 }); }
      else if (crew.teeter && level < 0.34) {
        const ids: Pid[] = [];
        for (const w of c.who) if (w.x * crew.teeter < -0.1 && !isMelon(w.id)) { bodies.get(w.id)!.saves++; ids.push(w.id); }
        crew.teeter = 0; ctx.emit('save', { c: c.id, ids }); ctx.sfx('applause', { vol: 0.3 }); hud();
      }
      crew.straight = damp(crew.straight, clamp(1.1 - level * 1.15 - (all / K) * 0.55, 0, 1), 3, dt);
      c.pace = Math.round(crew.straight * 10);
      c.prog = Math.max(1, c.prog - WALK[n]! * (0.3 + 0.7 * crew.straight) * (1 + HURRY * clamp(c.prog - other(c.id).prog, 0, 3)) * dt);
    }

    /** Two hats that meet over the window push each other away. Lean on them, or step aside. */
    function contact(): number {
      const [a, b] = state.coats, n = state.film.n;
      if (a.st !== 'up' || b.st !== 'up' || state.film.ph !== 'queue') { state.touch = false; return 0; }
      const over = (a.rad - b.rad) * TOP_SHIFT + (a.who[K - 1]!.x - b.who[K - 1]!.x) * LEAN + BRIM[n]! * 2 - offset(n, a.prog) - offset(n, b.prog);
      const now = over > 0;
      if (now && !state.touch) { ctx.sfx('hit_soft', { vol: 0.8 }); ctx.sfx('ooh', { vol: 0.5 }); ctx.emit('touch'); }
      if (!now && state.touch && over > -60) { if (over < -18) { apart = ctx.time; state.touch = false; } return 0; }
      state.touch = now;
      return now ? over * PUSH : 0;
    }

    function breeze(): number {
      if (state.film.n < 2) return 0;
      const t = ctx.time;
      if (!state.gust) {
        if (t < gustAt) return 0;
        state.gust = { at: Math.round((t + GUST_WARN) * 100) / 100, dir: rng.chance(0.7) ? 1 : -1 };
        ctx.sfx('whoosh_big', { vol: 0.5, rate: 0.7 });
      }
      const u = t - state.gust.at;
      if (u > GUST) { state.gust = null; gustAt = t + rng.range(4, 6); return 0; }
      return u > 0 ? state.gust.dir * 1.15 * Math.sin((u / GUST) * Math.PI) : 0;
    }

    /* ------------------------------------------------ melons */

    /** They do mean well. */
    function melon(w: Storey, c: Coat, dt: number) {
      const b = bodies.get(w.id)!, crew = crews[c.id]!, seen = crew.seen[Math.max(0, crew.seen.length - 34)] ?? { rad: 0, v: 0 }, q = state.trouble.find((o) => o.id === b.plan && o.st === 'near');
      const to = q && ctx.time >= b.go ? q.dir * 0.95 : clamp(-(seen.rad * 1.5 + seen.v * 0.3), -0.8, 0.8);
      b.want = approach(b.want, c.st === 'up' ? to : 0, dt * 1.5);
    }

    return {
      state,
      tick(dt) {
        const t = ctx.time, film = state.film, race = film.ph === 'queue' && !ctx.finished;
        for (const c of state.coats) {
          const crew = crews[c.id]!;
          crew.seen.push({ rad: c.rad, v: crew.v }); if (crew.seen.length > 45) crew.seen.shift();
          for (const w of c.who) if (isMelon(w.id)) melon(w, c, dt); else bodies.get(w.id)!.want = ctx.finished || film.ph === 'stamp' ? 0 : stick(ctx.pad(w.id), 0.14).x;
        }
        if (ctx.finished && act < ACTS.length && t >= film.at + LOOK + ACTS[act]!) {
          if (act === 0) { ctx.sfx('stamp'); ctx.sfx('cheer_big', { vol: 0.8 }); ctx.sfx('fanfare_big', { vol: 0.6 }); ctx.emit('verdict', { c: film.first }); }
          else if (act === 1) { ctx.sfx('wood', { rate: 0.7 }); ctx.sfx('gasp', { vol: 0.8 }); ctx.emit('hatch'); }
          else { ctx.sfx('laugh'); ctx.sfx('applause', { vol: 0.5 }); }
          act++;
        }
        if (film.ph === 'open' && t >= film.at + OPEN) queue();
        if (race && t >= waveAt && CLOCK[film.n]! - (t - film.at) > 2) wave();
        const shove = contact(), wind = race ? breeze() : 0;
        for (const c of state.coats) if (c.st === 'up') stand(c, dt, wind, -shove); else rise(c);
        if (film.ph === 'stamp') { const c = state.coats[film.first as 0 | 1]; c.prog = damp(c.prog, 1, 3, dt); }
        if (!race || state.film.ph !== 'queue') return;
        for (const q of state.trouble) if (q.st === 'near' && t >= q.at) { judge(q); state.trouble = state.trouble.map((o) => (o === q ? { ...q } : o)); }

        const left = CLOCK[film.n]! - (t - film.at);
        ctx.hud({ timer: Math.max(0, Math.ceil(left)) });
        const [a, b] = state.coats, home = state.coats.filter((c) => c.st === 'up' && c.prog <= 1);
        if (home.length) arrive(home.length > 1 ? ahead(a, b) : home[0]!, false); else if (left <= 0) arrive(ahead(a, b), true);
      },
      bot(pid, pad, dt) {
        const b = bodies.get(pid)!, c = state.coats[b.c], crew = crews[b.c]!, t = ctx.time, s = ctx.skill(pid);
        if (c.st !== 'up') { pad.x = approach(pad.x, 0, dt * 4); return; }
        const seen = crew.seen[Math.max(0, crew.seen.length - Math.round(b.lag * 60))] ?? { rad: 0, v: 0 };
        const q = state.trouble.find((o) => o.id === b.plan && (o.st === 'near' || t < o.at + 0.15)), me = c.who.findIndex((w) => w.id === pid);
        let to: number;
        if (q && t >= b.go) to = b.to;
        else {
          // Lean against the tilt, and a little against whoever is leaning away from something just now.
          const pal = state.trouble.find((o) => o.c === b.c && o.k !== me && o.st === 'near' && t > o.at - 0.8 + b.lag), slack = 0.05 + (1 - s) * 0.14;
          const feel = seen.rad * (1.5 + b.eager * 1.9) + seen.v * (0.1 + s * 0.6);
          to = Math.abs(feel) < slack ? 0 : -feel;
          if (pal) to -= pal.dir * 0.3 * s;
          to += Math.sin(t * 1.1 + b.drift) * 0.16 * (1.25 - s);
          // Close to the window some cannot resist leaning on the others for a moment, and then step back.
          if (offset(state.film.n, state.coats[0].prog) + offset(state.film.n, state.coats[1].prog) < 640 && other(b.c).st === 'up') {
            if (t > b.push + 5 && rng.chance(0.01 * b.eager)) b.push = t;
            if (t < b.push + 1.3) to += side(b.c) * 0.55; else if (t < b.push + 1.9) to -= side(b.c) * 0.7;
          }
        }
        pad.x = approach(pad.x, clamp(to, -1, 1), dt * (4 + s * 4)); pad.y = 0;
      },
      timeout: result,
    };
  },
});
