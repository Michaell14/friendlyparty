import { clamp, stick } from '@/shared/math';
import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { ACCUSE, BALLET, BEAT, CURTAIN, CYMBALS, DANCES, EXTRAS, FIRST, FLAG, GOAL, HITS, MISSES, PAIR_FROM, SHORT, slotX, type Dance, type State, type Swan } from './stage';

/** The light: top speed, how close it must be, and the breath after an accusation. */
const LIGHT = 1150, REACH = 125, AGAIN = 1.2;
/** A phone is a tenth of a second behind the music, so a late copy still counts. */
const GRACE = 0.2;
const SWIPES: Record<string, Dance> = { up: 0, left: 1, right: 2, down: 3 };
const WAYS = ['up', 'left', 'right', 'down'] as const;

/** How a computer swan fools around between two cymbals. */
interface Mind { next: number; sync: number; lag: number; final: Dance; doze: boolean; seen: [number, Dance][] }

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, solo = ctx.solo!, crew = ctx.teams[1]!, size = Math.max(6, crew.length);
    const cast: Pick<Swan, 'id' | 'n'>[] = [...crew.map((id) => ({ id, n: -1 })), ...Array.from({ length: size - crew.length }, (_, n) => ({ id: `swan${n}`, n }))];
    const places = () => rng.shuffle(cast.map((_, i) => i));
    const first = places();
    const state: State = {
      phase: 'show', swans: cast.map((c, i) => ({ ...c, slot: first[i]!, d: BALLET, ok: false, bare: false })), light: { x: 960, on: -1 },
      beat: 0, count: 0, marks: [], sum: 0, need: Math.ceil(size * CYMBALS * GOAL), hits: 0, misses: 0, pair: false,
    };
    const find = (id: string) => state.swans.find((s) => s.id === id)!;
    const nameOf = (id: string) => { const c = cast.find((q) => q.id === id)!; return c.n < 0 ? ctx.player(id).name : EXTRAS[c.n]!; };

    /* ------------------------------------------------------------ who leads whom: only here and on the cards */

    let leaders: string[] = [], retired = '';
    const follows = new Map<string, string>(), last = new Map<string, Dance>(), points = new Map<string, number>(cast.map((c) => [c.id, 0]));
    /** Since when each swan has been doing what it does, for the critic's eyes only. */
    const since = new Map<string, number>(cast.map((c) => [c.id, 0]));
    const minds = new Map<string, Mind>(cast.map((c) => [c.id, { next: 0, sync: 1, lag: 0.4, final: 0, doze: false, seen: [] }]));
    /** Hiccups in a row per leader, and everybody who has ever danced: an empty chair does not lead for long, and never again. */
    const hics = new Map<string, number>(), awake = new Set<string>(cast.filter((c) => c.n >= 0).map((c) => c.id));
    /** `turn`: seconds until the lead passes on by itself. */
    let left = FIRST, sec = 0, serial = 0, judging = -1, called: Dance[] = [], ready = 0, turn = -1;

    /** People lead more often than the extras, nobody twice in a row, no empty chair. In a small awake company the rules give way one by one. */
    function candidate(not: string[], before: string[]): string {
      const up = (c: { id: string }) => !serial || awake.has(c.id), free = cast.filter((c) => !not.includes(c.id));
      const tiers = [free.filter((c) => up(c) && c.id !== retired && !before.includes(c.id)), free.filter((c) => up(c) && c.id !== retired), free.filter(up), free];
      return rng.pick(tiers.find((l) => l.length)!.flatMap((c) => (c.n < 0 ? [c.id, c.id] : [c.id])));
    }
    function elect(two: boolean) {
      const before = leaders, a = candidate([], before);
      leaders = two ? [a, candidate([a], before)] : [a];
      last.clear(); follows.clear(); hics.clear();
      const mixed = rng.shuffle(cast.map((c) => c.id).filter((id) => !leaders.includes(id)));
      leaders.forEach((id) => follows.set(id, id));
      mixed.forEach((id, i) => follows.set(id, leaders[i % leaders.length]!));
      serial++; deal();
    }
    function deal() {
      for (const pid of crew) card(pid);
    }
    /** What the phone hides under a thumb. The word on the cover is the same for everybody, or a glance at the neighbour would be enough. */
    function card(pid: Pid) {
      const lead = follows.get(pid)!, mine = lead === pid, old = last.get(pid) ?? BALLET;
      const spec: ControllerSpec = {
        kind: 'swipe', dirs: ['up', 'left', 'right', 'down'], labels: { up: 'CHICKEN', left: 'ROBOT', right: 'DISCO', down: 'SUMO' }, label: 'Swipe a dance',
        secret: { label: 'Who leads?', text: !mine ? nameOf(lead) : old === BALLET ? 'You! A new dance every time.' : `You! Just not ${DANCES[old]} again.` },
        note: serial > 1 ? 'New leader. Check your card.' : 'Check your card in secret.', key: `lead${serial}`,
      };
      ctx.control(pid, spec);
    }
    const open = () => state.beat > 0 && state.phase === 'show' && ready <= 0 && !ctx.finished;
    const lamp = () => ctx.control(solo, { kind: 'pad', stick: 'x', title: 'Who is the leader?', note: state.beat ? `${HITS - state.hits} more ${HITS - state.hits === 1 ? 'hit wins' : 'hits win'}.` : 'Watch the first cymbal.', buttons: [{ id: 'a', label: 'ACCUSE', icon: 'eye', disabled: !open() }] });
    const board = () => ctx.hud({ label: `Cymbal ${Math.min(CYMBALS, state.beat + 1)}/${CYMBALS}` });

    const pan = (s: Swan) => clamp((slotX(s.slot, size) - 960) / 900, -0.8, 0.8), VOICE = ['duck', 'robot', 'sparkle', 'thud'] as const;
    function dance(id: string, d: Dance) {
      const s = find(id);
      if (d === BALLET || s.d === d || (state.phase !== 'show' && state.phase !== 'accuse')) return;
      s.d = d; since.set(id, ctx.time);
      ctx.sfx(VOICE[d], { vol: 0.22, pan: pan(s), rate: rng.range(0.9, 1.15) });
    }

    /* ------------------------------------------------------------ cymbal */

    function crash() {
      state.count = 0; judging = GRACE;
      called = leaders.map((id) => find(id).d);
      ctx.sfx('cymbal'); ctx.sfx('kick', { vol: 0.7 }); ctx.buzz(crew, 'hit'); ctx.emit('crash');
    }
    function judge() {
      const good: string[] = [], danced: Dance[] = []; let hic = 0;
      leaders.forEach((lead, k) => {
        // Changed a blink too late? Better than hiccups.
        const d = called[k] === last.get(lead) ? find(lead).d : called[k]!;
        // The same dance twice, or no dance at all: nothing to copy.
        if (d === BALLET || d === last.get(lead)) { hic++; hics.set(lead, (hics.get(lead) ?? 0) + 1); if (hics.get(lead)! > 1) turn = 1; }
        else { hics.set(lead, 0); danced.push(d); for (const s of state.swans) if (follows.get(s.id) === lead && (s.d === d || s.id === lead)) good.push(s.id); }
        last.set(lead, d); if (crew.includes(lead)) card(lead);
      });
      for (const id of good) { points.set(id, points.get(id)! + 1); if (cast.find((c) => c.id === id)!.n < 0) ctx.buzz(id, 'tick'); }
      state.sum += good.length; state.marks = [...state.marks, hic === leaders.length ? -1 : good.length]; state.beat++;
      ctx.emit('judge', { good, hic, danced });
      if (hic) ctx.sfx('burp', { vol: 0.7, rate: 1.5 }); else ctx.sfx(good.length * 2 >= size ? 'applause' : 'aww', { vol: 0.5 });
      if (good.length === size) ctx.sfx('combo5', { vol: 0.5 });
      clue(good, hic > 0);
      left = BEAT - GRACE;
      if (state.sum >= state.need || state.beat >= CYMBALS) { tally(); return; }
      if (state.beat === 1) { lamp(); ctx.buzz(solo, 'win'); }
      board(); plan();
      if (state.beat === PAIR_FROM) turn = 1;
    }

    /** The curtain falls, and when it rises the swans stand elsewhere and somebody else leads. */
    function fall() {
      const pair = state.beat >= PAIR_FROM && !state.pair;
      state.phase = 'curtain'; state.count = 0; turn = -1;
      ctx.sfx('whoosh_big', { rate: 0.8 }); ctx.emit('curtain', { pair });
      if (pair) state.pair = true;
      ctx.after(CURTAIN * 0.45, () => {
        const p = places();
        state.swans = state.swans.map((s, i) => ({ ...s, slot: p[i]!, d: BALLET, ok: false }));
        for (const c of cast) since.set(c.id, ctx.time);
        hunch.clear(); elect(state.beat >= PAIR_FROM);
        ctx.buzz(crew, [40, 60, 40]);
      });
      ctx.after(CURTAIN, () => { state.phase = 'show'; left = BEAT; sec = 0; plan(); lamp(); ctx.sfx('magic', { vol: 0.5 }); });
    }

    /* ------------------------------------------------------------ the critic */

    function accuse() {
      const s = state.swans.find((q) => q.slot === state.light.on);
      if (!s) { ctx.sfx('ui_error', { vol: 0.5 }); return; }
      const held = state.count; state.phase = 'accuse'; state.count = 0; ready = AGAIN; lamp();
      ctx.sfx('sting_suspense', { vol: 0.8 }); ctx.sfx('drumroll', { vol: 0.5 }); ctx.emit('accuse', { id: s.id });
      if (s.n < 0) ctx.buzz(s.id, 'hit');
      ctx.after(ACCUSE, () => {
        if (!leaders.includes(s.id)) {
          state.misses++; s.ok = true;
          ctx.sfx('wrong'); ctx.sfx('boo', { vol: 0.6 }); ctx.buzz(solo, 'lose'); ctx.emit('wrong', { id: s.id }); hunch.set(s.id, -99);
          if (state.misses >= MISSES) { over(1, 'The critic is shown out!'); return; }
          state.phase = 'show'; state.count = held; left = Math.max(left, 0.6); lamp(); return;
        }
        state.hits++; retired = s.id; s.bare = true;
        ctx.sfx('correct'); ctx.sfx('gasp', { vol: 0.8 }); ctx.buzz(solo, 'win'); ctx.emit('caught', { id: s.id, n: state.hits });
        if (state.hits >= HITS) { state.phase = 'done'; ctx.after(1.1, () => over(0, 'The critic unmasked them!')); return; }
        state.phase = 'curtain'; ctx.after(1.1, () => fall());
      });
    }

    /** The flag is reached, or the music is over. */
    function tally() {
      const made = state.sum >= state.need;
      state.phase = 'tally'; lamp(); ctx.hud({ label: null });
      ctx.sfx(made ? 'combo5' : 'drumroll', { vol: 0.8 }); ctx.emit('tally', { made }); ctx.buzz(made ? crew : solo, 'win');
      if (!made) ctx.after(1.1, () => ctx.sfx('sting_bad', { vol: 0.5 }));
      ctx.after(made ? FLAG : SHORT, () => (made ? over(1, 'The swans take a bow!') : over(0, 'The critic gets the last word!')));
    }
    function over(winner: number, title: string) {
      state.phase = 'done'; state.count = 0;
      const scores: Record<Pid, number> = { [solo]: state.hits + 1 - state.misses / 10 }, display: Record<Pid, string> = { [solo]: `${state.hits} of ${HITS} caught` }, stats: Record<Pid, Record<string, number>> = { [solo]: { hits: state.hits } };
      for (const id of crew) { const p = points.get(id)!; scores[id] = p; display[id] = `${p} ${p === 1 ? 'copy' : 'copies'}`; stats[id] = { correct: p }; }
      ctx.hud({ label: null }); ctx.emit('unmask', { ids: leaders, text: title }); ctx.sfx(winner ? 'cheer_big' : 'fanfare_small');
      ctx.finish({ scores, winner, display, stats }, { outro: 4.5, banner: '' });
    }

    /* ------------------------------------------------------------ computer swans */

    /** What everybody has in mind until the next cymbal. */
    function plan() {
      for (const c of cast) {
        const m = minds.get(c.id)!, skill = c.n < 0 ? ctx.skill(c.id) : 0.5, old = last.get(c.id) ?? BALLET;
        m.next = rng.range(0.3, 1.6); m.seen = []; m.doze = rng.chance(0.42 - skill * 0.34);
        m.sync = leaders.includes(c.id) ? rng.range(0.9, 2.4) : rng.range(0.9, 2.1); m.lag = rng.range(0.4, 1.1) * (1.4 - skill * 0.5);
        m.final = rng.pick([0, 1, 2, 3].filter((d) => d !== old)) as Dance;
      }
    }
    /** Fools around, and in the last moments before the cymbal does what the leader does, or what the card made it: the leader. */
    function fool(id: string, dt: number): Dance | null {
      const m = minds.get(id)!, lead = follows.get(id)!, mine = lead === id, now = find(id).d;
      if (!mine) { const d = find(lead).d; if (m.seen.at(-1)?.[1] !== d) m.seen.push([ctx.time, d]); }
      if (left > m.sync) { if ((m.next -= dt) > 0) return null; m.next = rng.range(1, 2.6); return rng.pick([0, 1, 2, 3].filter((d) => d !== now)) as Dance; }
      if (mine) return now === m.final ? null : m.final;
      if (m.doze) return null;
      let want: Dance = BALLET;
      for (const [at, d] of m.seen) if (ctx.time - at >= m.lag) want = d;
      return want === BALLET || want === now ? null : want;
    }

    /* ------------------------------------------------------------ the critic's notes */

    const hunch = new Map<string, number>();
    let aim = '', wait = 0, roam = 960;
    function clue(good: string[], hic: boolean) {
      const skill = ctx.isBot(solo) ? ctx.skill(solo) : 0;
      // The leader settled first; whoever missed the dance is hardly the one who chose it.
      const order = good.slice().sort((a, b) => since.get(a)! - since.get(b)!);
      for (const s of state.swans) {
        const k = order.indexOf(s.id), noise = rng.gauss() * (1.25 - skill * 0.7), early = k < 0 ? 0 : Math.max(0, 1.1 - k * 0.45);
        hunch.set(s.id, (hunch.get(s.id) ?? 0) + (hic ? 0 : k < 0 ? (state.pair ? -0.5 : -1.5) : early) + noise * 0.75);
      }
      wait = rng.range(0.7, 2.6); aim = '';
    }
    function critic(pad: { x: number; tapA(): void }, dt: number) {
      const skill = ctx.skill(solo), rank = state.swans.filter((s) => !s.ok).sort((a, b) => (hunch.get(b.id) ?? 0) - (hunch.get(a.id) ?? 0)), [a, b] = rank;
      wait -= dt;
      if (!aim && wait <= 0 && open() && a && b) {
        const gap = (hunch.get(a.id) ?? 0) - (hunch.get(b.id) ?? 0), chances = CYMBALS - state.beat;
        // Patient at first, less so toward the end.
        if (gap > 0.5 + chances * 0.1 - (HITS - state.hits) * 0.16) aim = a.id; else { wait = 1.5; roam = slotX(rng.pick(rank.slice(0, 3)).slot, size) + rng.range(-40, 40); }
      }
      const to = aim ? slotX(find(aim).slot, size) + Math.sin(ctx.time * 2) * 12 : roam + Math.sin(ctx.time * 0.9) * 70, d = to - state.light.x;
      pad.x = clamp(d / 200, -1, 1) * (aim ? 1 : 0.7);
      if (aim && Math.abs(d) < 50 && open()) { aim = ''; wait = 2 + (1 - skill); pad.tapA(); }
    }

    elect(false); plan(); lamp(); board();

    return {
      state,
      tick(dt) {
        const pad = ctx.pad(solo), q = stick(pad, 0.12);
        if (!ctx.finished && state.phase !== 'accuse') {
          const x = clamp(state.light.x + q.x * (0.4 + 0.6 * Math.abs(q.x)) * LIGHT * dt, 180, 1740), near = state.swans.reduce((a, b) => (Math.abs(slotX(b.slot, size) - x) < Math.abs(slotX(a.slot, size) - x) ? b : a)), on = Math.abs(slotX(near.slot, size) - x) < REACH ? near.slot : -1;
          if (Math.abs(x - state.light.x) > 0.01 || on !== state.light.on) state.light = { x, on };
        }
        if (ctx.finished || state.phase !== 'show') return;
        if (ready > 0 && (ready -= dt) <= 0) lamp();
        if (turn > 0 && (turn -= dt) <= 0) { fall(); return; }
        if (judging >= 0) { judging -= dt; if (judging < 0) judge(); return; }
        for (const c of cast) if (c.n >= 0) { const d = fool(c.id, dt); if (d !== null) dance(c.id, d); }
        if (open() && pad.aDown) { accuse(); return; }
        left -= dt;
        const n = left <= 3 ? Math.ceil(left) : 0;
        if (n !== sec) { sec = n; state.count = Math.max(0, n); if (n > 0) { ctx.sfx('count_tick', { vol: 0.8, rate: 1.15 - n * 0.08 }); ctx.sfx('tom', { vol: 0.5 }); ctx.buzz(crew, 'tick'); } }
        if (left <= 0) crash();
      },
      onAction(pid, a) { if (a.k === 'swipe' && pid !== solo) { awake.add(pid); dance(pid, SWIPES[a.v]!); } },
      bot(pid, pad, dt) {
        if (pid === solo) { critic(pad, dt); return; }
        if (state.phase !== 'show' || judging >= 0) return;
        const d = fool(pid, dt); if (d !== null && d !== BALLET) pad.act({ k: 'swipe', v: WAYS[d] });
      },
      timeout: () => ({ scores: { [solo]: state.hits }, winner: 0 }),
    };
  },
});
