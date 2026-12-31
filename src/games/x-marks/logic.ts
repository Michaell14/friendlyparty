import { clamp } from '@/shared/math';
import { defineLogic } from '@/shared/types';
import type { Pid } from '@/shared/types';
import { chestsFor, CURSE, GUARD, HELLO, PICK, PURSE, ROUNDS, SHOW, type Kind } from './tide';

export interface Chest { id: string; kind: Kind; /** null = nobody knows yet */ v: number | null }
export interface Seat { id: Pid; coins: number; /** has made up their mind */ set: boolean }
export interface Landing { id: Pid; /** chest number, -1 = stayed at sea */ c: number; gain: number }
export interface Haul { v: number; who: Pid[]; /** parrot's share */ bird: number }
export interface State {
  phase: { st: 'hello' | 'pick' | 'show' | 'end'; at: number };
  round: { n: number; /** the rule that is new this round */ news: string };
  chests: Chest[];
  seats: Seat[];
  /** Whom the thief's chest robs. */
  leader: Pid | null;
  parrot: number;
  show: { picks: Landing[]; hauls: Haul[] } | null;
}
const round3 = (v: number) => Math.round(v * 1000) / 1000;

export default defineLogic<State>({
  create(ctx) {
    const { rng, ids } = ctx, m = chestsFor(ids.length), order = rng.shuffle(ids);
    const picks = new Map<Pid, number>(), alone = new Map<Pid, number>(ids.map((id) => [id, 0])), due = new Map<Pid, number>();
    let values: number[] = [], closeAt = 0;
    const state: State = { phase: { st: 'hello', at: 0 }, round: { n: 0, news: '' }, chests: [], seats: ids.map((id) => ({ id, coins: PURSE, set: false })), leader: null, parrot: 0, show: null };
    const seat = (id: Pid) => state.seats.find((s) => s.id === id)!, name = (id: Pid) => ctx.player(id).name;
    const hud = (label?: string) => ctx.hud({ scores: Object.fromEntries(state.seats.map((s) => [s.id, s.coins])), ...(label ? { label } : {}) });

    /** m different numbers from lo to hi, small and large well mixed. */
    function spread(lo: number, hi: number): number[] {
      const step = (hi - lo) / (m - 1), out: number[] = [];
      for (let i = 0; i < m; i++) out.push(Math.max((out[i - 1] ?? lo - 1) + 1, Math.round(lo + (i + (i && i < m - 1 ? rng.range(-0.35, 0.35) : 0)) * step)));
      return rng.shuffle(out);
    }

    function open(n: number) {
      const lead = state.seats.reduce((a, b) => (b.coins > a.coins ? b : a)), some = order.find((id) => seat(id).coins === lead.coins)!;
      values = spread([1, 1, 2, 2, 3, 4, 6][n - 1]!, [9, 10, 12, 13, 14, 16, 20][n - 1]!);
      const spots = rng.shuffle(values.map((_, i) => i)), kinds = values.map((): Kind => 'plain');
      const put = (k: Kind, v?: number) => { const i = spots.pop()!; kinds[i] = k; if (v !== undefined) values[i] = v; };
      const many = Math.round(ids.length * 1.9) + 4, loot = Math.min(10, lead.coins);
      if (n === 2 || n === 6) put('hidden', rng.pick([1, 3, 6, 11, 15, 18]));
      if (n === 3 || n === 6) put('share', many + (n === 6 ? 4 : 0));
      if (n === 4 || n === 6) put('curse', n === 6 ? 21 : 17);
      if (n === 5) put('steal', loot);
      if (n === ROUNDS) { put('hoard', clamp(state.parrot, 24, 36)); put('steal', loot); }
      const news = ['Alone at a chest? It is yours.', 'One chest will not say what is inside.', 'New: a chest you may share.', `New: a cursed chest. Crowds pay ${CURSE}.`, `New: a chest that robs ${name(some)}.`, 'All tricks at once.', 'Last round. The parrot risks its hoard.'][n - 1]!;
      state.phase = { st: 'pick', at: round3(ctx.time) }; state.round = { n, news }; state.leader = some; state.show = null;
      state.chests = values.map((v, i) => ({ id: `${n}${i}`, kind: kinds[i]!, v: kinds[i] === 'hidden' ? null : v }));
      state.seats = state.seats.map((s) => ({ ...s, set: false }));
      picks.clear(); closeAt = ctx.time + PICK * ctx.patience;
      ctx.sfx('place', { vol: 0.7 }); ctx.sfx(n === ROUNDS ? 'sting_suspense' : n > 1 ? 'reveal' : 'bell', { vol: 0.5 });
      hud(n === ROUNDS ? 'Last round' : `Round ${n}/${ROUNDS}`);
      for (const id of ids) {
        due.set(id, ctx.time + rng.range(1.5, 4.6) + (1 - ctx.skill(id)) * rng.range(0, 1.6));
        ctx.control(id, {
          kind: 'choice', key: `r${n}`, layout: 'grid', title: n === ROUNDS ? 'Last round' : `Round ${n} of ${ROUNDS}`, prompt: 'Which chest, all alone?', endsAt: closeAt,
          options: state.chests.map((c, i) => ({ id: String(i), label: c.v === null ? '?' : c.kind === 'steal' ? `Steal ${c.v}` : `${c.v} ${c.v === 1 ? 'coin' : 'coins'}`, sub: hint(c, id), icon: { plain: 'chest', hidden: 'question', share: 'heart', curse: 'skull', steal: 'hand', hoard: 'crown' }[c.kind] })),
        });
      }
    }
    const hint = (c: Chest, id: Pid) => ({ plain: undefined, hidden: 'Surprise', share: 'Split between all there', curse: `Shared? Pay ${CURSE}`, steal: state.leader === id ? `Guard it: +${GUARD}` : `From ${name(state.leader!)}`, hoard: "The parrot's hoard" })[c.kind];

    function sail() {
      const hauls: Haul[] = values.map((v, i) => ({ v, who: ids.filter((id) => picks.get(id) === i), bird: 0 })), gain = new Map<Pid, number>(ids.map((id) => [id, 0]));
      const add = (id: Pid, d: number) => gain.set(id, gain.get(id)! + d);
      hauls.forEach((h, i) => {
        const kind = state.chests[i]!.kind, solo = h.who.length === 1 ? h.who[0]! : null;
        if (!h.who.length) return;
        if (kind === 'share') { const each = Math.ceil(h.v / h.who.length); for (const id of h.who) add(id, each); return; }
        if (kind === 'steal') { if (solo === state.leader && solo) add(solo, GUARD); else if (solo) { add(solo, h.v); add(state.leader!, -h.v); } } else if (solo) add(solo, h.v); else {
          h.bird = h.v;
          if (kind === 'curse') for (const id of h.who) { const fee = Math.min(CURSE, seat(id).coins); add(id, -fee); h.bird += fee; }
        }
        if (solo) alone.set(solo, alone.get(solo)! + 1);
      });
      state.phase = { st: 'show', at: round3(ctx.time) };
      state.show = { hauls, picks: ids.map((id) => ({ id, c: picks.get(id) ?? -1, gain: Math.max(gain.get(id)!, -seat(id).coins) })) };
      ctx.hud({ timer: null }); ctx.control('all', { kind: 'info', icon: 'chest', title: 'Row!', body: 'Eyes on the TV.' });
      const crowds = hauls.filter((h, i) => h.who.length > 1 && state.chests[i]!.kind !== 'share'), solos = hauls.filter((h) => h.who.length === 1), birds = hauls.filter((h) => h.bird);
      ctx.sfx('whistle', { vol: 0.4 }); ctx.sfx('splash_small', { vol: 0.7 }); ctx.after(0.5, () => ctx.sfx('splash_small', { vol: 0.5, rate: 1.2 }));
      ctx.after(SHOW.arrive, () => { ctx.sfx('wood', { vol: 0.8 }); crowds.slice(0, 3).forEach((_, k) => ctx.after(k * 0.14, () => { ctx.sfx(k % 2 ? 'bonk' : 'punch', { vol: 0.8, rate: 1 + k * 0.1 }); })); for (const h of crowds) for (const id of h.who) ctx.buzz(id, 'hit'); });
      ctx.after(SHOW.open, () => { if (solos.length) { ctx.sfx('chest'); ctx.sfx('coin_many', { vol: 0.8 }); } if (state.show!.picks.some((p) => p.gain >= 15)) ctx.sfx('cheer', { vol: 0.7 }); });
      if (birds.length) ctx.after(SHOW.parrot, () => { ctx.sfx('flap'); ctx.sfx('steal', { vol: 0.6 }); ctx.sfx('laugh', { vol: 0.4 }); });
      ctx.after(SHOW.open + 0.35, () => {
        const res = state.show!;
        state.seats = state.seats.map((s) => ({ ...s, coins: s.coins + res.picks.find((p) => p.id === s.id)!.gain }));
        state.parrot += birds.reduce((a, h) => a + h.bird, 0); hud();
        for (const p of res.picks) {
          const h = hauls[p.c], kind = state.chests[p.c]?.kind, robbed = p.id === state.leader && hauls.some((o, i) => state.chests[i]!.kind === 'steal' && o.who.length === 1 && o.who[0] !== p.id), rivals = h ? h.who.length - 1 : 0;
          ctx.buzz(p.id, p.gain > 0 ? 'win' : 'lose');
          ctx.control(p.id, {
            kind: 'info', tone: p.gain > 0 ? 'good' : 'bad', title: p.gain > 0 ? `+${p.gain}` : p.gain < 0 ? `−${-p.gain}` : 'Nothing', note: robbed ? 'Somebody robbed you, too.' : undefined,
            body: !h ? 'You stayed at sea.' : kind === 'share' ? (rivals ? `Split with ${rivals} more.` : 'Nobody came to share.') : rivals ? `${rivals === 1 ? name(h.who.find((o) => o !== p.id)!) : `${rivals} others`} had the same idea.` : p.id === state.leader && kind === 'steal' ? 'Guarded. Well smelled.' : 'All yours.',
          });
        }
      });
      ctx.after(SHOW.end, () => { if (state.round.n < ROUNDS) open(state.round.n + 1); else done(); });
    }

    function result() {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const s of state.seats) {
        // Level on coins: whoever had more chests to themselves.
        const solo = alone.get(s.id)!; scores[s.id] = s.coins + solo / 20; stats[s.id] = { coins: s.coins, correct: solo };
        display[s.id] = `${s.coins} ${s.coins === 1 ? 'coin' : 'coins'}${state.seats.some((o) => o !== s && o.coins === s.coins) ? `, ${solo} alone` : ''}`;
      }
      return { scores, display, stats };
    }
    function done() {
      state.phase = { st: 'end', at: round3(ctx.time) }; ctx.control('all', { kind: 'info', icon: 'chest', title: 'Land ahoy', body: 'Eyes on the TV.' });
      ctx.sfx('cheer_big'); ctx.sfx('coin_many'); ctx.finish(result(), { outro: 4.8, banner: '' });
    }

    ctx.control('all', { kind: 'info', icon: 'chest', title: 'Oars out', body: 'Chests come up in a moment.' });
    hud(`${ROUNDS} rounds`); ctx.after(HELLO, () => open(1));

    return {
      state,
      tick() {
        if (state.phase.st !== 'pick') return;
        const left = closeAt - ctx.time; ctx.hud({ timer: Math.max(0, Math.ceil(left)) });
        if (left <= 0 || (picks.size === ids.length && ctx.time > state.phase.at + 1.2)) sail();
      },
      onAction(id, act) {
        if (act.k !== 'choice' || state.phase.st !== 'pick' || picks.has(id)) return;
        const c = Number(act.v[0]); if (!Number.isInteger(c) || c < 0 || c >= m) return;
        picks.set(id, c); state.seats = state.seats.map((s) => (s.id === id ? { ...s, set: true } : s)); ctx.emit('set', { id }); ctx.sfx('answer_lock', { vol: 0.5 });
        if (picks.size === ids.length) closeAt = Math.min(closeAt, ctx.time + 0.6);
      },
      bot(id, pad) {
        if (state.phase.st !== 'pick' || picks.has(id) || ctx.time < due.get(id)!) return;
        // Beginners run for the big number; the clever ones know that everybody does.
        const skill = ctx.skill(id), pull = rng.chance(0.3 + (1 - skill) * 0.4) ? 1.7 : rng.range(-0.2, 0.7);
        const want = state.chests.map((c) => {
          if (c.kind === 'share') return 8 ** pull * 1.5;
          if (c.kind === 'steal') return id === state.leader ? 9 : (c.v ?? 0) ** pull * 0.9 + 0.1;
          return (c.v ?? 8) ** pull * (c.kind === 'curse' ? 0.7 : 1);
        });
        let x = rng.next() * want.reduce((a, b) => a + b, 0), i = 0; while (i < m - 1 && (x -= want[i]!) > 0) i++;
        pad.act({ k: 'choice', v: [String(i)] });
      },
      timeout: result,
    };
  },
});
