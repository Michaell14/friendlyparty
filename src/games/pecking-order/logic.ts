import { ORDERS, type OrderItem, type OrderSet } from '@/content/orders';
import { clamp, clamp01 } from '@/shared/math';
import { defineLogic, type BotPad, type Pid, type Timer } from '@/shared/types';
import { billAt, CATS, EARLY, PERFECT, ROUNDS, showSec, stepAt, SHOW, SWAP, type Cat } from './show';

/** Time to sort. It ends as soon as everybody has sent. */
const THINK = 15, VOTE = 4.5, LID = 0.55;
/** How hard the sets may be, from the first round on. */
const LEVEL: readonly (readonly number[])[] = [[1], [1, 2], [2], [2, 3]];

export interface Coop {
  id: Pid; eggs: number; sent: boolean;
  /** Whom this player's chick is sitting on. Everybody may see it: the orders are sealed by then. */
  peck: Pid | null;
  vote: number | null;
}
export interface Item { id: string; label: string; /** which of the five hens carries the sign */ hen: number; /** the last round is about the players */ pid?: Pid }
export interface Answer { id: Pid; /** neighbour pairs the right way round, from the bottom up */ ok: boolean[]; all: boolean; early: boolean; gain: number }
export interface Peck { by: Pid; at: Pid; /** 1 = stolen, -1 = paid, 0 = nobody knew better */ won: -1 | 0 | 1 }
export interface State {
  phase: { st: 'ask' | 'show' | 'vote' | 'swap' | 'end'; at: number };
  round: { n: number; ask: string; from: string; to: string; items: Item[] };
  p: Coop[];
  /** Exists only once all orders are in: laptops receive the state. */
  show: { truth: { id: string; show: string }[]; answers: Answer[]; pecks: Peck[]; moral: string } | null;
  ballot: { name: string }[] | null;
  /** The topic that won the vote. */
  next: number | null;
}
interface Mind { order: string[]; at: number; peckAt: number; voteAt: number; sure: number }

export default defineLogic<State>({
  create(ctx) {
    const { rng, ids } = ctx, n = ids.length, name = (id: Pid) => ctx.player(id).name;
    const state: State = { phase: { st: 'ask', at: 0 }, round: { n: 0, ask: '', from: '', to: '', items: [] }, p: ids.map((id) => ({ id, eggs: 0, sent: false, peck: null, vote: null })), show: null, ballot: null, next: null };
    const coop = (id: Pid) => state.p.find((c) => c.id === id)!, touch = () => { state.p = state.p.slice(); };
    /** The right order with its values, kept here until the reveal. */
    let truth: { id: string; value: number; show: string }[] = [], hard = 1, cat: Cat = 'nature', topics: Cat[] = [], ends = 0, tick = 99, wait: Timer | null = null;
    const sent = new Map<Pid, { order: string[]; at: number }>(), minds = new Map<Pid, Mind>(), used = new Set<OrderSet>(), past = new Set<Cat>();
    const tally = new Map(ids.map((id) => [id, { time: 0, rounds: 0, pairs: 0, perfect: 0, stolen: 0, lost: 0 }]));

    const last = () => state.round.n === ROUNDS, worth = () => (last() ? 2 : 1);
    const info = (id: Pid | 'all', title: string, body: string, tone: 'good' | 'bad' | 'calm' = 'calm') => ctx.control(id, { kind: 'info', title, body, tone });
    const hud = () => ctx.hud({ scores: Object.fromEntries(state.p.map((c) => [c.id, last() && state.phase.st !== 'end' ? '?' : c.eggs])) });
    /** One deadline at a time; while it runs, the clock of the round stands still. */
    const next = (sec: number, fn: () => void) => { wait?.cancel(); wait = ctx.after(sec, () => { wait = null; fn(); }); };
    const go = (st: State['phase']['st']) => { state.phase = { st, at: ctx.time }; };

    /* ------------------------------------------------------------ the question */

    function deal(from: Cat): OrderSet {
      const free = ctx.stock(ORDERS, (o) => o.cat + o.d).filter((o) => !used.has(o)), fits = (o: OrderSet, k: number) => o.cat === from && LEVEL[Math.min(k, LEVEL.length - 1)]!.includes(o.d), k = state.round.n - 1;
      const set = rng.pick([free.filter((o) => fits(o, k)), free.filter((o) => o.cat === from), free].find((l) => l.length)!);
      used.add(set); past.add(from); return set;
    }
    /** What tonight's guests look like on a perch. Nobody has looked any of this up. */
    function aboutUs(): OrderSet | { ask: string; from: string; to: string; d: 2; items: (OrderItem & { pid: Pid })[] } {
      const want = Math.min(5, n), wait = (id: Pid) => { const t = tally.get(id)!; return t.time / Math.max(1, t.rounds); };
      const facts = [
        { ask: 'Most eggs first: no peeking at the score', from: 'Most eggs', to: 'Fewest eggs', of: (id: Pid) => coop(id).eggs, show: (x: number) => (x === 1 ? '1 egg' : `${x} eggs`), up: false, like: 3 },
        { ask: 'Quickest first: who sends before thinking?', from: 'Quickest', to: 'Slowest', of: (id: Pid) => Math.round(wait(id) * 10) / 10, show: (x: number) => `${x.toFixed(1)} seconds`, up: true, like: 2 },
        { ask: 'Longest name first: use your fingers', from: 'Longest', to: 'Shortest', of: (id: Pid) => [...name(id).replace(/\s/g, '')].length, show: (x: number) => `${x} letters`, up: false, like: 2 },
      ].map((f) => {
        // One player per value, so that there is only one right order.
        const by = new Map<number, Pid[]>(); for (const id of ids) by.set(f.of(id), [...(by.get(f.of(id)) ?? []), id]);
        return { ...f, by };
      }), good = facts.filter((f) => f.by.size >= want), pool = good.length ? good : [facts.slice().sort((a, b) => b.by.size - a.by.size)[0]!];
      const f = pool.flatMap((x) => Array.from({ length: x.like }, () => x))[rng.int(0, pool.reduce((a, x) => a + x.like, 0) - 1)]!;
      const values = rng.shuffle([...f.by.keys()]).slice(0, want).sort((a, b) => (f.up ? a - b : b - a));
      return { ask: f.ask, from: f.from, to: f.to, d: 2, items: values.map((x) => { const pid = rng.pick(f.by.get(x)!); return { label: name(pid), value: x, show: f.show(x), pid }; }) };
    }

    function ask() {
      // The same five hens all evening: each waits on the place the last reveal gave it, and only the signs change.
      const hens = truth.map((t) => state.round.items.find((x) => x.id === t.id)!.hen);
      const k = state.round.n + 1; state.round = { ...state.round, n: k };
      const set = k === ROUNDS ? aboutUs() : deal(cat), m = set.items.length;
      hard = set.d;
      // Ids say nothing about the order, and nobody gets more than a hint of it for free.
      const keys = rng.shuffle(['a', 'b', 'c', 'd', 'e'].slice(0, m)); truth = set.items.map((it, i) => ({ id: keys[i]!, value: it.value, show: it.show }));
      const all: Omit<Item, 'hen'>[] = set.items.map((it, i) => ({ id: keys[i]!, label: it.label, ...('pid' in it ? { pid: (it as { pid: Pid }).pid } : null) }));
      let items = all; for (let i = 0; i < 40; i++) { items = rng.shuffle(all); const right = pairs(items.map((x) => x.id)).filter(Boolean).length; if (right >= 1 && right <= Math.max(1, m - 3)) break; }
      state.round = { n: k, ask: set.ask, from: set.from, to: set.to, items: items.map((it, i) => ({ ...it, hen: hens[i] ?? i })) }; state.show = null; state.ballot = null; state.next = null;
      for (const c of state.p) { c.sent = false; c.peck = null; c.vote = null; } touch();
      sent.clear(); minds.clear(); tick = 99; wait?.cancel(); wait = null; go('ask');
      ends = ctx.time + THINK * ctx.patience;
      ctx.control('all', { kind: 'order', key: `r${k}`, prompt: set.ask, endsAt: ends, items: items.map(({ id, label }) => ({ id, label })) });
      ctx.hud({ label: k === ROUNDS ? 'Double eggs' : `${k} of ${ROUNDS}` }); hud();
      ctx.emit('ask'); ctx.sfx('whoosh', { vol: 0.6 }); ctx.sfx('duck', { vol: 0.5, rate: 1.5 });
    }

    /** From the bottom up: is each thing above the one that belongs right below it? */
    function pairs(order: string[] | undefined): boolean[] {
      const at = (i: number) => order!.indexOf(truth[i]!.id);
      return Array.from({ length: truth.length - 1 }, (_, i) => { const low = truth.length - 1 - i; return !!order && at(low - 1) < at(low); });
    }

    function send(id: Pid, order: string[]) {
      const c = coop(id); if (state.phase.st !== 'ask' || c.sent) return;
      const at = clamp(ctx.time - state.phase.at, 0, THINK * ctx.patience), t = tally.get(id)!;
      sent.set(id, { order, at }); t.time += at; t.rounds++; c.sent = true; touch();
      const done = state.p.filter((x) => x.sent).length;
      ctx.emit('sent', { id }); ctx.sfx('answer_lock', { vol: 0.7, rate: 0.85 + done * 0.05 });
      if (done === n) { info(id, 'Sent', 'Eyes on the perch.'); next(LID, reveal); return; }
      ctx.control(id, { kind: 'choice', key: `p${state.round.n}`, title: 'Peck somebody?', prompt: last() ? 'Your order beats theirs: 2 eggs for you.' : 'Your order beats theirs: an egg for you.', layout: 'grid', endsAt: ends, options: [...ids.filter((o) => o !== id).map((o) => ({ id: o, label: name(o), char: ctx.player(o).char, color: ctx.player(o).color })), { id: '-', label: 'Nobody', icon: 'heart' }] });
    }
    function peck(id: Pid, rival: string) {
      const c = coop(id); if (!c.sent || c.peck || state.phase.st !== 'ask') return;
      if (!ids.includes(rival) || rival === id) { info(id, 'How kind', 'The hens are watching.'); return; }
      c.peck = rival; touch(); info(id, `You peck ${name(rival)}`, 'Now be right.');
      ctx.emit('peck', { by: id, at: rival }); ctx.sfx('wood', { vol: 0.5, rate: 1.7 }); ctx.buzz(rival, 'tick');
    }

    /* ------------------------------------------------------------ the truth */

    function reveal() {
      if (state.phase.st !== 'ask') return;
      const k = worth(), m = truth.length, orders = ids.flatMap((id) => (sent.has(id) ? [sent.get(id)!.order] : [])), perfect = ids.filter((id) => pairs(sent.get(id)?.order).every(Boolean)).sort((a, b) => sent.get(a)!.at - sent.get(b)!.at);
      const answers: Answer[] = ids.map((id) => { const ok = pairs(sent.get(id)?.order), all = perfect.includes(id), early = perfect[0] === id; return { id, ok, all, early, gain: 0 }; });
      const good = (id: Pid) => answers.find((a) => a.id === id)!.ok.filter(Boolean).length;
      const pecks: Peck[] = state.p.flatMap((c) => (c.peck ? [{ by: c.id, at: c.peck, won: Math.sign(good(c.id) - good(c.peck)) as -1 | 0 | 1 }] : []));
      // Who is pecked from all sides loses one egg, not seven; the farm pays the rest.
      const bill = new Map<Pid, number>(ids.map((id) => [id, 0])), add = (id: Pid, x: number) => bill.set(id, bill.get(id)! + x), robbed = new Set<Pid>();
      for (const q of pecks) { if (q.won > 0) { add(q.by, k); tally.get(q.by)!.stolen++; if (!robbed.has(q.at)) { robbed.add(q.at); add(q.at, -k); } } else if (q.won < 0) { add(q.by, -k); add(q.at, k); tally.get(q.at)!.stolen++; tally.get(q.by)!.lost++; } }
      for (const a of answers) { const t = tally.get(a.id)!, own = (good(a.id) + (a.all ? PERFECT : 0) + (a.early ? EARLY : 0)) * k, have = coop(a.id).eggs + own, paid = Math.max(-have, bill.get(a.id)!); a.gain = own + paid; t.pairs += good(a.id); if (a.all) t.perfect++; if (!sent.has(a.id)) { t.time += THINK * ctx.patience; t.rounds++; } }
      state.show = { truth: truth.map(({ id, show }) => ({ id, show })), answers, pecks, moral: moral(answers, orders) };
      go('show'); ctx.hud({ timer: null }); ctx.emit('show'); ctx.sfx('drumroll', { vol: 0.5 });
      for (const c of state.p) info(c.id, c.sent ? 'Sent' : 'No order this time', c.sent ? 'Eyes on the perch.' : 'The next one is yours.');

      const at = (s: number, fn: () => void) => ctx.after(s, fn), egg = (i: number) => answers.filter((a) => a.ok[i]);
      for (let i = 1; i < m; i++) at(stepAt(i) + SHOW.land + 0.08, () => {
        const list = egg(i - 1); for (const a of list) { coop(a.id).eggs += k; ctx.buzz(a.id, 'tick'); } touch(); hud();
        if (list.length) ctx.sfx((['combo1', 'combo2', 'combo3', 'combo4'] as const)[i - 1]!, { vol: 0.6 });
      });
      at(billAt(m), () => {
        for (const a of answers) if (a.all) { coop(a.id).eggs += (PERFECT + (a.early ? EARLY : 0)) * k; ctx.buzz(a.id, 'win'); } touch(); hud();
        if (perfect.length) { ctx.sfx('gem'); ctx.sfx(perfect.length > n / 2 ? 'applause' : 'cheer', { vol: 0.7 }); } else ctx.sfx(answers.some((a) => good(a.id) > 2) ? 'ooh' : 'aww', { vol: 0.6 });
      });
      at(billAt(m) + SHOW.peck, () => {
        for (const c of state.p) c.eggs = Math.max(0, c.eggs + bill.get(c.id)!); touch(); hud();
        if (pecks.some((q) => q.won > 0)) ctx.sfx('steal', { vol: 0.6 }); if (pecks.some((q) => q.won < 0)) ctx.sfx('laugh', { vol: 0.45 });
        for (const a of answers) { const x = `${a.gain > 0 ? '+' : ''}${a.gain} ${Math.abs(a.gain) === 1 ? 'egg' : 'eggs'}`; info(a.id, a.all ? (a.early ? 'All right, and first!' : 'All right!') : `${good(a.id)} of ${m - 1} pairs right`, a.gain ? x : 'No eggs. The hens say sorry.', a.gain > 0 ? 'good' : 'bad'); }
      });
      next(showSec(m), () => (last() ? end() : state.round.n === ROUNDS - 1 ? swap() : vote()));
    }

    /** One line on how it went. What most people got wrong is the most interesting part. */
    function moral(answers: Answer[], orders: string[][]): string {
      const label = (i: number) => state.round.items.find((x) => x.id === truth[i]!.id)!.label, all = answers.filter((a) => a.all);
      if (!orders.length) return 'Nobody sent anything. The hens did it alone.';
      if (all.length === n) return 'Everybody knew. The hens are impressed.';
      let worst = 0, much = 0; for (let i = 0; i < truth.length - 1; i++) { const wrong = orders.filter((o) => o.indexOf(truth[i]!.id) > o.indexOf(truth[i + 1]!.id)).length; if (wrong > much) { much = wrong; worst = i; } }
      if (all.length === 1 && much < orders.length * 0.75) return `Only ${name(all[0]!.id)} got them all.`;
      if (much > orders.length / 2) return `${much === orders.length ? 'Everybody' : `${much} of ${orders.length}`} had ${label(worst + 1)} before ${label(worst)}.`;
      return all.length ? `${all.length} perfect orders. Show-offs.` : 'Nobody got all of them. Close, though.';
    }

    /* ------------------------------------------------------------ between rounds */

    function vote() {
      const left = (Object.keys(CATS) as Cat[]).filter((c) => !past.has(c)); topics = rng.shuffle(left).slice(0, 3);
      state.ballot = topics.map((c) => ({ name: CATS[c] })); ends = ctx.time + VOTE * ctx.patience; go('vote'); tick = 99;
      ctx.control('all', { kind: 'choice', key: `v${state.round.n}`, title: 'What next?', layout: 'big', endsAt: ends, options: topics.map((c, i) => ({ id: String(i), label: CATS[c], color: ['#e8573c', '#f3b632', '#2f9c8f'][i]! })) });
      ctx.emit('vote'); ctx.sfx('card', { vol: 0.5 });
    }
    function cast(id: Pid, i: number) {
      const c = coop(id); if (state.phase.st !== 'vote' || c.vote !== null || state.next !== null || !topics[i]) return;
      c.vote = i; touch(); ctx.emit('cast', { id, i }); ctx.sfx('vote', { vol: 0.5, rate: 0.9 + i * 0.1 }); info(id, CATS[topics[i]!], 'Good choice. Probably.');
      if (state.p.every((x) => x.vote !== null)) count();
    }
    function count() {
      if (state.next !== null) return;
      const votes = topics.map((_, i) => state.p.filter((c) => c.vote === i).length), top = Math.max(...votes), i = rng.pick(votes.flatMap((x, j) => (x === top ? [j] : [])));
      state.next = i; cat = topics[i]!; ctx.hud({ timer: null }); ctx.emit('chosen', { i }); ctx.sfx('ding', { vol: 0.7 }); next(0.85, ask);
    }
    function swap() {
      go('swap'); ctx.hud({ label: 'Last round' });
      info('all', 'Last round', 'This one is about you lot. Double eggs.');
      ctx.emit('swap'); ctx.sfx('sting_reveal', { vol: 0.8 }); ctx.sfx('duck', { rate: 1.3, vol: 0.6 }); next(SWAP * (1 + (ctx.patience - 1) / 2), ask);
    }

    const rank = (c: Coop) => c.eggs + clamp(0.9 - tally.get(c.id)!.time / (ROUNDS * THINK * 2), 0, 0.9);
    function end() {
      go('end'); hud(); ctx.sfx('fanfare_big'); ctx.sfx('cheer_big');
      ctx.finish({
        scores: Object.fromEntries(state.p.map((c) => [c.id, rank(c)])), display: Object.fromEntries(state.p.map((c) => [c.id, c.eggs === 1 ? '1 egg' : `${c.eggs} eggs`])),
        stats: Object.fromEntries(ids.map((id) => { const t = tally.get(id)!; return [id, { correct: t.pairs, perfect: t.perfect, steals: t.stolen }]; })),
      }, { outro: 4.8, banner: '' });
    }

    /* ------------------------------------------------------------ bots */

    const taste = new Map(ids.map((id) => [id, rng.shuffle(Object.keys(CATS) as Cat[])]));
    function mind(id: Pid): Mind {
      let m = minds.get(id); if (m) return m;
      const sk = ctx.skill(id), fav = taste.get(id)!.indexOf(cat), feel = last() ? 0.1 : fav < 3 ? 0.2 : fav > 6 ? -0.15 : 0, sure = clamp01(sk * 0.75 + feel + 0.25 - (hard - 1) * 0.12), fog = 2.5 - sure * 2.1;
      const order = truth.map((t, i) => ({ id: t.id, k: i + rng.range(-1, 1) * fog })).sort((a, b) => a.k - b.k).map((x) => x.id);
      m = { order, sure, at: 4.6 + rng.range(0.3, 3.4) * (1.5 - sk * 0.7) + hard * 0.3, peckAt: rng.range(0.5, 1.5), voteAt: rng.range(0.5, 1.5) };
      minds.set(id, m); return m;
    }
    function bot(id: Pid, pad: BotPad, dt: number) {
      const c = coop(id), m = mind(id), st = state.phase.st;
      if (st === 'ask' && !c.sent) { if (ctx.time - state.phase.at > m.at) pad.act({ k: 'order', v: m.order }); } else if (st === 'ask' && !c.peck && (m.peckAt -= dt) < 0) {
        m.peckAt = 99; if (rng.chance(0.5 - m.sure * 0.4)) { pad.act({ k: 'choice', v: ['-'] }); return; }
        // The leader is a popular perch; quiet ones who still have not sent look easy.
        const top = Math.max(...state.p.map((x) => x.eggs)), want = (x: Coop) => (x.eggs === top && top > 0 ? 0.5 : 0) + (x.sent ? 0 : 0.35) + rng.range(0, 1.2);
        pad.act({ k: 'choice', v: [state.p.filter((x) => x.id !== id).map((x) => [x.id, want(x)] as const).sort((a, b) => b[1] - a[1])[0]![0]] });
      } else if (st === 'vote' && c.vote === null && (m.voteAt -= dt) < 0) { m.voteAt = 99; const t = taste.get(id)!; pad.act({ k: 'choice', v: [String(topics.map((x, i) => [i, t.indexOf(x)] as const).sort((a, b) => a[1] - b[1])[0]![0])] }); }
    }

    cat = rng.pick(['nature', 'nature', 'food', 'oddities', 'sport'] as const); ask();
    return {
      state,
      tick() {
        const st = state.phase.st; if ((st !== 'ask' && st !== 'vote') || state.next !== null || wait) return;
        const left = ends - ctx.time, sec = Math.max(0, Math.ceil(left));
        if (sec < tick) { tick = sec; ctx.hud({ timer: st === 'ask' ? sec : null }); if (st === 'ask' && sec > 0 && sec <= 3) ctx.sfx('time_low', { rate: 1 + (3 - sec) * 0.08 }); }
        if (left <= 0) { if (st === 'ask') reveal(); else count(); }
      },
      onAction(id, a) {
        if (a.k === 'order') send(id, a.v);
        else if (a.k === 'choice') { if (state.phase.st === 'vote') cast(id, Number(a.v[0])); else peck(id, a.v[0]!); }
      },
      bot,
      timeout: () => ({ scores: Object.fromEntries(state.p.map((c) => [c.id, rank(c)])) }),
    };
  },
});
