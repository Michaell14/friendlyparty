import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { BEAT, bulge, EARLY, FALL, FLY, GONG_FROM, LATE, OFFERS, RAISE, STRIKE, worth } from './goods';

export interface Home {
  /** 0 = still watching, 1 = has a heap, 2 = goes to bed with nothing */
  st: 0 | 1 | 2;
  /** What the heap was worth; null while it is under a cloth. */
  got: number | null;
  /** Everything bought so far, one letter each. */
  all: string;
  /** Whoever goes without gets a goose, to throw at the others once they have a heap of their own. */
  goose: 0 | 1;
}
export interface State {
  offer: number;
  ph: 'open' | 'sell' | 'over' | 'end';
  /** The things in the order they landed. Under a cloth only their bulges. */
  heap: string;
  /** Geese from a sofa: their place in the heap, and whose they were. */
  gifts: Record<number, Pid>;
  total: number | null;
  left: number;
  mallet: boolean;
  /** How the offer ended, and what would have come next (never known before). */
  end: '' | 'sold' | 'gong';
  next: string;
  homes: Record<Pid, Home>;
}

const OPEN = 2.1, OVER = 3.1, UNVEIL = 1.1;
/** The first tie-break of the last heap: everybody within this time is in, and it goes to whoever has less. */
const TIE = 0.15, GONG_AT = 0.25, MOST = 11, HONK = 0.9;
/** A thrown goose: no accident right after BUY, one at a time, and a breath before the next gift. */
const ARM = 0.35, APART = 0.45, BREATH = 0.8;

/** One big key for everybody; the goose is a second one, and it wakes up once you have bought. */
const keys = (label: 'BUY' | 'HONK', off: boolean, goose: 0 | 1, throws: boolean, note?: string): ControllerSpec => ({
  kind: 'pad',
  buttons: [{ id: 'a', label, color: label === 'BUY' ? '#ffc64a' : '#ff9e7a', ...(off ? { disabled: true } : null) }, ...(goose ? [{ id: 'b' as const, label: 'GOOSE', color: '#d9cff5', ...(throws ? null : { disabled: true }) }] : [])],
  ...(note ? { note } : null),
});

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.ids.length;
    const state: State = { offer: 0, ph: 'open', heap: '', gifts: {}, total: 0, left: n - 1, mallet: false, end: '', next: '', homes: Object.fromEntries(ctx.ids.map((id) => [id, { st: 0, got: null, all: '', goose: 0 }])) };
    const books = new Map(ctx.ids.map((id) => [id, { points: 0, best: 0, heaps: 0, quick: 0, geese: 0, boughtAt: -9, throwAt: Infinity, honkAt: -9, hidden: '', mood: ctx.rng.next(), want: ctx.rng.next(), decided: -1, buyAt: Infinity }]));
    /** What really lies there, also under the cloth, and what lay there before the last landing. */
    let real = '', count = 0, nextAt = 0, phaseEnd = OPEN, gongAt = Infinity, bad = 0;
    /** Every heap of this offer, with the time from which it lay there. */
    let log: { at: number; heap: string }[] = [];
    /** Geese on their way from a sofa to the stage. */
    let air: { id: Pid; at: number }[] = [];
    let claims: { id: Pid; at: number; heap: string }[] = [], claimEnd = Infinity;
    const offer = () => OFFERS[state.offer]!, factor = () => (offer().double ? 2 : 1);
    const watching = () => ctx.ids.filter((id) => state.homes[id]!.st === 0);

    /** The keys as they should be right now. */
    function pad(id: Pid, note?: string) {
      const h = state.homes[id]!;
      if (h.st === 1) ctx.control(id, keys('HONK', false, h.goose, state.ph === 'sell' && state.left > 0, note));
      else ctx.control(id, keys('BUY', state.ph !== 'sell' || h.st === 2, h.goose, false, note));
    }
    for (const id of ctx.ids) pad(id);
    const hud = () => ctx.hud({ label: `Offer ${state.offer + 1} of ${OFFERS.length}`, scores: Object.fromEntries(ctx.ids.map((id) => [id, books.get(id)!.points])) });
    hud();

    function draw(): string {
      // Never three nasty ones in a row, and the first gift is always a gift.
      const nasty = count > 1 && bad < 2 && ctx.rng.chance(0.28), from = count >= GONG_FROM - 1 ? LATE : EARLY;
      bad = nasty ? bad + 1 : 0;
      if (nasty) return ctx.rng.chance(0.6) ? 'G' : 'S';
      const fresh = [...from].filter((c) => !real.includes(c));
      return ctx.rng.pick(fresh.length ? fresh : [...from]);
    }

    /** `gift` = it comes from the channel. A goose from a sofa leaves the mallet and its timing alone. */
    function land(codes: string, gift = true) {
      const cloth = offer().cloth;
      real += codes; count = real.length; log.push({ at: ctx.time + FALL, heap: real });
      state.heap = cloth ? [...real].map(bulge).join('') : real;
      state.total = cloth ? null : worth(real) * factor();
      ctx.emit('land', { n: codes.length });
      ctx.after(FALL, () => {
        if (codes.includes('G')) ctx.sfx('duck', { rate: cloth ? 0.95 : 1 });
        if (codes.includes('S')) { ctx.sfx('page'); ctx.sfx(cloth ? 'slide' : 'powerdown', { vol: 0.5 }); }
        if (/[a-z]/.test(codes)) { ctx.sfx('place'); if (!cloth) ctx.sfx('ding', { vol: 0.5, rate: 0.85 + Math.min(0.6, count * 0.05) }); }
      });
      if (!gift) { nextAt = Math.max(nextAt, ctx.time + BREATH); return; }
      state.mallet = false; nextAt = ctx.time + BEAT;
      if (count >= GONG_FROM && gongAt === Infinity) gongAt = ctx.time + STRIKE;
    }

    function open() {
      const o = offer();
      state.ph = 'open'; state.heap = ''; state.gifts = {}; state.total = 0; state.left = o.one ? 1 : n - 1; state.mallet = false; state.end = ''; state.next = '';
      real = ''; log = []; air = []; count = bad = 0; gongAt = Infinity; claims = []; claimEnd = Infinity; phaseEnd = ctx.time + OPEN;
      for (const id of ctx.ids) { const h = state.homes[id]!, b = books.get(id)!; h.st = 0; h.got = null; b.decided = -1; b.buyAt = b.throwAt = Infinity; b.hidden = ''; b.want = b.mood * 0.5 + ctx.rng.next() * 0.5; }
      for (const id of ctx.ids) pad(id, state.homes[id]!.goose ? 'Buy first. Then the goose.' : undefined);
      hud();
      ctx.sfx('reveal', { vol: 0.7 });
    }

    function sell(id: Pid, heap: string) {
      const h = state.homes[id]!, b = books.get(id)!, cloth = offer().cloth, value = worth(heap) * factor();
      b.quick += state.left; h.st = 1; state.left--;
      b.heaps++; b.hidden = heap; b.boughtAt = ctx.time;
      if (!cloth) pay(id);
      pad(id, h.goose && state.left ? 'Throw it at the rest!' : cloth ? 'Yours. Now confuse the others.' : `Yours: ${value}`);
      ctx.emit('buy', { id, heap: cloth ? [...heap].map(bulge).join('') : heap, got: cloth ? null : value });
      ctx.sfx('bell', { vol: 0.7 }); ctx.sfx(cloth || value > 0 ? 'coin_many' : 'aww', { vol: 0.6 }); ctx.buzz(id, cloth || value > 0 ? 'win' : 'lose');
    }
    /** The heap comes home: points and things. */
    function pay(id: Pid) {
      const h = state.homes[id]!, b = books.get(id)!, value = worth(b.hidden) * factor();
      b.points += value; b.best = Math.max(b.best, value); h.got = value; h.all += b.hidden; b.hidden = '';
      hud();
    }

    /** What lay there when the key went down: a thing counts from the moment it has landed on the screen. */
    function seen(at: number) { let heap = log[0]!.heap; for (const l of log) if (l.at <= at) heap = l.heap; return heap; }

    /** Revenge, white and furious. It lands like any gift, only that nobody asked for it. */
    function toss(id: Pid) {
      const h = state.homes[id]!, b = books.get(id)!;
      if (!h.goose || h.st !== 1 || state.ph !== 'sell' || state.left < 1 || ctx.time < b.boughtAt + ARM) return;
      h.goose = 0; b.geese++; pad(id, 'Off it goes.');
      air.push({ id, at: Math.max(ctx.time + FLY, (air.at(-1)?.at ?? 0) + APART) });
      nextAt = Math.max(nextAt, air.at(-1)!.at + BREATH);
      ctx.sfx('throw', { vol: 0.7 }); ctx.sfx('duck', { rate: 1.25 }); ctx.emit('goose', { id, sec: air.at(-1)!.at - ctx.time });
      for (const q of watching()) ctx.buzz(q, 'tick');
    }

    function press(id: Pid, at: number) {
      const h = state.homes[id]!, b = books.get(id)!;
      if (h.st === 1) {
        if (ctx.time - b.honkAt < HONK) return;
        b.honkAt = ctx.time; ctx.sfx('duck', { vol: 0.32, rate: 0.8 + ctx.player(id).slot * 0.07 }); ctx.emit('honk', { id });
        return;
      }
      if (h.st !== 0 || state.ph !== 'sell' || state.left < 1 || !real || claims.some((c) => c.id === id)) return;
      if (state.left > 1) { sell(id, seen(at)); check(); return; }
      // The last heap waits a blink, so that a slower Wi-Fi is not a lost heap.
      if (!claims.length) claimEnd = ctx.time + TIE;
      claims.push({ id, at, heap: seen(at) });
    }

    function lastHeap() {
      const points = (id: Pid) => books.get(id)!.points;
      claims.sort((p, q) => points(p.id) - points(q.id) || p.at - q.at);
      const [win, ...late] = claims;
      claims = []; claimEnd = Infinity;
      sell(win!.id, win!.heap);
      if (late.length) ctx.emit('tie', { id: win!.id, others: late.map((c) => c.id) });
      check();
    }

    function check() { if (state.ph === 'sell' && (state.left < 1 || !watching().length)) over('sold'); }

    function over(end: 'sold' | 'gong') {
      state.ph = 'over'; state.end = end; state.mallet = false;
      // Too late to land: these turn round and come home.
      for (const a of air) state.homes[a.id]!.goose = 1;
      air = [];
      const next = draw(), cloth = !!offer().cloth;
      phaseEnd = ctx.time + OVER + (cloth ? UNVEIL : state.offer ? 0 : 0.8);
      const without = watching(), again = state.offer + 1 < OFFERS.length;
      for (const id of without) state.homes[id]!.st = 2;
      for (const id of ctx.ids) { pad(id, state.homes[id]!.st === 2 ? 'No heap this time' : undefined); if (state.homes[id]!.st === 2) ctx.buzz(id, 'lose'); }
      // The consolation prize, with the compliments of the channel.
      if (again && without.length) ctx.after(1.25, () => { for (const id of without) { state.homes[id]!.goose = 1; pad(id, 'But wait: a goose, for next time!'); } ctx.sfx('duck', { rate: 1.1 }); ctx.emit('prize', { ids: without }); });
      if (end === 'sold') ctx.sfx('fanfare_small', { vol: 0.8 });
      ctx.after(0.45, () => ctx.sfx('aww', { vol: 0.6 }));
      if (!cloth) { state.next = next; return; }
      ctx.sfx('drumroll', { vol: 0.7 });
      ctx.after(UNVEIL, () => {
        state.heap = real; state.total = worth(real) * factor(); state.next = next;
        for (const id of ctx.ids) if (state.homes[id]!.st === 1) { pay(id); pad(id, `Yours: ${state.homes[id]!.got}`); }
        ctx.sfx('whoosh'); ctx.sfx('sting_reveal', { vol: 0.8 }); ctx.emit('unveil');
      });
    }

    function result() {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const id of ctx.ids) {
        const b = books.get(id)!;
        // Equal points: the better single heap wins, then whoever was quicker on the key.
        scores[id] = b.points + Math.max(0, b.best) / 100 + b.quick / 10000;
        display[id] = ctx.ids.some((q) => q !== id && books.get(q)!.points === b.points) ? `${b.points} points, best heap ${Math.max(0, b.best)}` : `${b.points} points`;
        stats[id] = { coins: Math.max(0, b.points), correct: b.heaps, hits: b.geese };
      }
      return { scores, display, stats };
    }

    return {
      state,
      tick() {
        for (const id of ctx.ids) { const p = ctx.pad(id); if (ctx.finished) break; if (p.aDown) press(id, p.aAt); if (p.bDown) toss(id); }
        if (ctx.finished) return;
        const t = ctx.time;
        if (state.ph === 'open') {
          if (t < phaseEnd) return;
          state.ph = 'sell';
          const o = offer();
          land(o.cloth ? 'p' : o.start);
          for (const id of ctx.ids) pad(id);
        } else if (state.ph === 'sell') {
          if (t >= claimEnd) lastHeap();
          if (state.ph !== 'sell') return;
          if (gongAt < Infinity) {
            if (!state.mallet && t >= gongAt - (STRIKE - RAISE) && t < gongAt) { state.mallet = true; ctx.sfx('laser_charge', { vol: 0.25, rate: 0.6 }); }
            if (t >= gongAt) {
              gongAt = Infinity; state.mallet = false;
              if (count >= MOST || ctx.rng.chance(GONG_AT)) {
                ctx.sfx('gong'); ctx.emit('gong');
                // Whoever pressed before the stroke still gets the heap, however slow the Wi-Fi.
                nextAt = Infinity; ctx.after(0.16, () => { if (claims.length) lastHeap(); if (state.ph === 'sell') over('gong'); });
              } else { ctx.sfx('swing', { vol: 0.4 }); ctx.emit('phew'); }
            }
          }
          if (air.length && t >= air[0]!.at) { state.gifts = { ...state.gifts, [count]: air.shift()!.id }; land('G', false); }
          else if (t >= nextAt) { const one = draw(); land(offer().twins ? one + draw() : one); }
        } else if (state.ph === 'over' && t >= phaseEnd) {
          if (state.offer + 1 < OFFERS.length) { state.offer++; open(); }
          else { state.ph = 'end'; ctx.sfx('cheer_big'); ctx.hud({ label: null }); ctx.finish(result(), { outro: 4.4 }); }
        }
      },
      bot(id, pad) {
        const h = state.homes[id]!, b = books.get(id)!, skill = ctx.skill(id), t = ctx.time;
        if (h.st === 1 && h.goose && state.ph === 'sell') {
          // A goose is for a heap that is worth spoiling, or for the last chance to get rid of it.
          const last = state.offer === OFFERS.length - 1;
          if (b.throwAt === Infinity) b.throwAt = t + ctx.rng.range(0.38, 0.9) + (last ? 0 : b.mood * 0.6);
          if (t >= b.throwAt) { if ((state.total ?? 9) > (last ? 2 : 5) && ctx.rng.chance(0.9)) pad.tapB(); b.throwAt = t + 0.7; }
          return;
        }
        if (h.st === 1) { if (b.mood > 0.4 && t - b.honkAt > 1.8 && ctx.rng.chance(b.mood * 0.01)) pad.tapA(); return; }
        if (h.st !== 0 || state.ph !== 'sell') return;
        if (b.decided !== count) {
          // Once per landing: look at the heap, weigh it, and make up one's mind some time before the next one.
          b.decided = count;
          const rivals = watching().length, o = offer();
          // Under the cloth all they have are the bulges and the honking.
          let t0 = 0;
          if (o.cloth) for (const c of state.heap) t0 += c === '4' ? -4 : c === '0' ? -6 : [0, 2.4, 4.6, 7.4][Number(c)]!; else t0 = state.total! / factor();
          const armed = ctx.ids.filter((q) => state.homes[q]!.goose && state.homes[q]!.st === 1).length;
          const guess = t0 + ctx.rng.range(-1, 1) * (3.8 - skill * 3), nerves = Math.max(0, count - GONG_FROM + 1) * 0.7 + armed * 1.6;
          // Everybody has a price in mind. It drops when only one rival is left, and with every raise of the mallet.
          const price = o.one ? 1 + b.want * 5 : rivals <= 2 ? 5.5 + b.want * 6 : 8 + b.want * 9 + (o.twins ? 3 : 0) - (o.double ? 5 : 0);
          const go = guess > 0.5 && guess >= price - nerves - h.goose * 2;
          b.buyAt = go ? t + FALL + ctx.rng.range(0.16, 0.34 + (1 - skill) * 0.7) : Infinity;
        }
        // The mallet makes the nervous ones buy whatever lies there.
        if (state.mallet && b.buyAt === Infinity && (state.total ?? 5) > 3 && ctx.rng.chance(0.012 * (1.1 - b.want))) b.buyAt = t;
        if (t >= b.buyAt) { b.buyAt = Infinity; pad.tapA(); }
      },
      timeout: result,
    };
  },
});
