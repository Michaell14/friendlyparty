import { clamp } from '@/shared/math';
import { defineLogic } from '@/shared/types';
import type { Pid } from '@/shared/types';
import { chestsFor, CURSE, GUARD, HELLO, PICK, PURSE, ROUNDS, SHOW, TALK, type Kind } from './tide';

export interface Chest { id: string; kind: Kind; /** null = nobody knows yet */ v: number | null }
export interface Seat { id: Pid; coins: number; /** has made up their mind */ set: boolean }
export interface Landing { id: Pid; /** chest number, -1 = stayed at sea */ c: number; gain: number }
export interface Haul { v: number; who: Pid[]; /** parrot's share */ bird: number }
export interface State {
  phase: { st: 'hello' | 'pick' | 'talk' | 'show' | 'end'; at: number };
  round: { n: number; /** the rule that is new this round */ news: string };
  chests: Chest[];
  seats: Seat[];
  /** Whom the thief's chest robs. */
  leader: Pid | null;
  parrot: number;
  /** What the parrot has blabbed out: always true, never which chest. `who` had better think again. */
  gossip: { text: string; who: Pid[]; clash: boolean } | null;
  show: { picks: Landing[]; hauls: Haul[]; /** changed their mind after the gossip */ moved: Pid[] } | null;
}
/** The special chests on the phone: like on the TV, but light enough for dark letters. */
const PAINT: Partial<Record<Kind, string>> = { hidden: '#bda4f0', share: '#86dba3', curse: '#9ff06a', steal: '#ff8578', hoard: '#ffc23d' };
const round3 = (v: number) => Math.round(v * 1000) / 1000;

export default defineLogic<State>({
  create(ctx) {
    const { rng, ids } = ctx, m = chestsFor(ids.length), order = rng.shuffle(ids);
    const picks = new Map<Pid, number>(), alone = new Map<Pid, number>(ids.map((id) => [id, 0])), due = new Map<Pid, number>(), first = new Map<Pid, number>();
    let values: number[] = [], closeAt = 0;
    const state: State = { phase: { st: 'hello', at: 0 }, round: { n: 0, news: '' }, chests: [], seats: ids.map((id) => ({ id, coins: PURSE, set: false })), leader: null, parrot: 0, gossip: null, show: null };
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
      const news = ['Alone at a chest? It is yours.', 'One chest will not say what is inside.', 'New: a chest you may share.', `New: a cursed chest. Crowds pay ${CURSE}.`, `New: a chest that robs ${name(some)}.`, 'All tricks at once.', 'Last round. The parrot feels generous.'][n - 1]!;
      state.phase = { st: 'pick', at: round3(ctx.time) }; state.round = { n, news }; state.leader = some; state.show = state.gossip = null;
      state.chests = values.map((v, i) => ({ id: `${n}${i}`, kind: kinds[i]!, v: kinds[i] === 'hidden' ? null : v }));
      state.seats = state.seats.map((s) => ({ ...s, set: false }));
      picks.clear(); first.clear(); closeAt = ctx.time + PICK * ctx.patience;
      ctx.sfx('place', { vol: 0.7 }); ctx.sfx(n === ROUNDS ? 'sting_suspense' : n > 1 ? 'reveal' : 'bell', { vol: 0.5 });
      hud(n === ROUNDS ? 'Last round' : `Round ${n}/${ROUNDS}`);
      for (const id of ids) { due.set(id, ctx.time + rng.range(1.3, 4.2) + (1 - ctx.skill(id)) * rng.range(0, 1.4)); ask(id); }
    }
    /** Seven rows of buttons in the order of the chests. An answer can be changed until the boats leave. */
    function ask(id: Pid) {
      const n = state.round.n, talk = state.phase.st === 'talk' ? state.gossip : null, rivals = talk?.clash && talk.who.includes(id) ? talk.who.filter((o) => o !== id) : [], mine = picks.get(id);
      ctx.control(id, {
        kind: 'choice', key: `r${n}`, layout: 'grid', changeable: true, picked: mine === undefined ? undefined : [String(mine)], endsAt: closeAt,
        title: rivals.length ? 'Stay or go?' : talk ? 'Last chance to switch' : n === ROUNDS ? 'Last round' : `Round ${n} of ${ROUNDS}`,
        prompt: rivals.length ? `${rivals.map(name).join(' and ')} ${rivals.length > 1 ? 'want' : 'wants'} it too.` : talk ? 'The parrot has talked.' : 'Pick what nobody else picks.',
        options: state.chests.map((c, i) => ({ id: String(i), label: c.v === null ? '?' : c.kind === 'steal' ? `Steal ${c.v}` : `${c.v} ${c.v === 1 ? 'coin' : 'coins'}`, sub: hint(c, id), color: PAINT[c.kind], icon: { plain: 'chest', hidden: 'question', share: 'heart', curse: 'skull', steal: 'hand', hoard: 'crown' }[c.kind] })),
      });
    }
    const hint = (c: Chest, id: Pid) => ({ plain: undefined, hidden: 'Surprise', share: 'Split by all there', curse: `Shared? Pay ${CURSE}`, steal: state.leader === id ? `Guard it: +${GUARD}` : `From ${name(state.leader!)}`, hoard: 'Jackpot' })[c.kind];

    /** With everybody's mind made up, the parrot says one true thing about it. Then there is a moment to think again. */
    function blab() {
      const said: { w: number; text: string; who: Pid[]; clash: boolean }[] = [], list = (who: Pid[]) => `${who.slice(0, -1).map(name).join(', ')} and ${name(who.at(-1)!)}`;
      let crowds = 0, dry = 0;
      state.chests.forEach((c, i) => {
        const who = ids.filter((id) => picks.get(id) === i); if (c.kind === 'share') return;
        if (who.length > 1) { crowds++; said.push({ w: 2 + values[i]! / 6, text: who.length < 4 ? `${list(who)} want the same chest.` : `${['Four', 'Five', 'Six', 'Seven', 'Eight'][who.length - 4]} of you want the same chest.`, who: who.length < 4 ? who : [], clash: true }); }
        if (c.kind === 'steal' && who.length === 1 && who[0] !== state.leader) said.push({ w: 2.5, text: `Somebody is on the way to rob ${name(state.leader!)}.`, who: [state.leader!], clash: false });
        if (!who.length && c.v !== null && c.kind !== 'steal') dry = Math.max(dry, c.v);
      });
      if (dry) said.push({ w: crowds ? 0.7 : 2.5, text: `Nobody wants the ${dry}. Just saying.`, who: [], clash: false });
      if (!crowds) said.push({ w: 1.5, text: 'No crowds so far. Nobody move.', who: [], clash: false });
      let x = rng.next() * said.reduce((a, o) => a + o.w, 0); const { w: _, ...line } = said.find((o) => (x -= o.w) <= 0) ?? said[0]!;
      for (const [id, c] of picks) first.set(id, c);
      state.phase = { st: 'talk', at: round3(ctx.time) }; state.gossip = line; closeAt = ctx.time + TALK * ctx.patience;
      ctx.sfx('flap', { vol: 0.6 }); ctx.after(0.45, () => { ctx.sfx('duck', { vol: 0.7, rate: 1.55 }); if (line.clash) ctx.sfx('gasp', { vol: 0.5 }); }); ctx.after(0.8, () => ctx.sfx('duck', { vol: 0.5, rate: 1.75 }));
      for (const id of ids) {
        const c = state.chests[picks.get(id) ?? -1], named = line.who.includes(id), worth = c?.v ?? 8, odds = named ? 0.5 : line.clash && !line.who.length ? 0.3 : dry > worth + 3 && line.text.startsWith('Nobody') ? 0.3 : 0.06;
        due.set(id, rng.chance(odds) ? ctx.time + rng.range(1.1, TALK - 0.3) : Infinity); ask(id); if (named) ctx.buzz(id, 'hit');
      }
    }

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
      state.show = { hauls, moved: ids.filter((id) => first.has(id) && first.get(id) !== picks.get(id)), picks: ids.map((id) => ({ id, c: picks.get(id) ?? -1, gain: Math.max(gain.get(id)!, -seat(id).coins) })) };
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
        const st = state.phase.st; if (st !== 'pick' && st !== 'talk') return;
        const left = closeAt - ctx.time; ctx.hud({ timer: Math.max(0, Math.ceil(left)) });
        if (left <= 0) { if (st === 'pick' && state.round.n > 1) blab(); else sail(); }
      },
      onAction(id, act) {
        const st = state.phase.st; if (act.k !== 'choice' || (st !== 'pick' && st !== 'talk')) return;
        const c = Number(act.v[0]), old = picks.get(id); if (!Number.isInteger(c) || c < 0 || c >= m || c === old) return;
        picks.set(id, c);
        // Everybody hears that somebody has changed their mind. Nobody hears who.
        if (old !== undefined) { if (st === 'talk') ctx.sfx('splash_small', { vol: 0.5, rate: 1.4 }); return; }
        state.seats = state.seats.map((s) => (s.id === id ? { ...s, set: true } : s)); ctx.emit('set', { id }); ctx.sfx('answer_lock', { vol: 0.5 });
        if (st === 'pick' && picks.size === ids.length) closeAt = Math.min(closeAt, Math.max(state.phase.at + 1.2, ctx.time + 0.6));
      },
      bot(id, pad) {
        const st = state.phase.st, old = picks.get(id); if ((st !== 'pick' && st !== 'talk') || (st === 'pick' && old !== undefined) || ctx.time < due.get(id)!) return;
        due.set(id, Infinity);
        // Beginners take what looks nice. The clever ones find the balance where every chest is worth the same once the crowd is
        // counted in, and then lean towards the big numbers: only the first place counts.
        const others = ids.length - 1, face = state.chests.map((c) => c.v ?? 8), clever = rng.chance(ctx.skill(id) * 2 - 0.5);
        const odds = (c: Chest, v: number, worth: number) => clamp(c.kind === 'share' ? (v / worth - 1) / others : c.kind === 'curse' ? 1 - ((worth + CURSE) / (v + CURSE)) ** (1 / others) : 1 - (worth / v) ** (1 / others), 0, 1);
        let lo = 0.01, hi = 60; for (let k = 0; k < 24; k++) { const mid = (lo + hi) / 2; if (state.chests.reduce((sum, c, i) => sum + odds(c, face[i]!, mid), 0) > 1) lo = mid; else hi = mid; }
        const want = state.chests.map((c, i) => (i === old ? 0 : c.kind === 'steal' && id === state.leader ? (st === 'talk' ? 1e4 : 0.3) : clever ? (odds(c, face[i]!, lo) + 1e-4) * face[i]! ** 0.6 : face[i]! ** 0.4));
        let x = rng.next() * want.reduce((a, b) => a + b, 0), i = 0; while (i < m - 1 && (x -= want[i]!) > 0) i++;
        pad.act({ k: 'choice', v: [String(i)] });
      },
      timeout: result,
    };
  },
});
