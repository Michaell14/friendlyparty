import { MOST_LIKELY } from '@/content/mostLikely';
import { defineLogic, type BotPad, type ControllerSpec, type Pid } from '@/shared/types';
import { STUNTS, type Stunt } from './poses';

export const PAGES = 6;
/** Stars for voting with the crowd, for a right "Not me" and for a right "That's me". */
export const CROWD = 2, MODEST = 1;
export const boast = (players: number) => (players <= 5 ? 3 : 4);
const ASK = 17, DARE = 9, LIVE = 12, HURRY = 6;

/** ask = vote, then "will it be you?" · dare = only the second question · live = votes stick at once and can be moved · show = the reveal · spread = everybody's awards */
export type Phase = 'ask' | 'dare' | 'live' | 'show' | 'spread';
export interface Entry { id: Pid; award: string; more: number }
export interface State {
  page: { no: number; text: string; live: boolean };
  ph: Phase;
  /** Game time at which the phase began. */
  at: number;
  done: Pid[];
  /** [voter, votes for]: empty until the reveal, except on the live page. */
  votes: [Pid, Pid][];
  /** Who said "That's me": also a secret until the reveal. */
  claims: Pid[];
  /** Poses people struck on their phones while waiting; everybody else looks as the photographer found them. */
  pose: Record<Pid, Stunt>;
  out: { win: Pid[]; award: string; pts: Record<Pid, number> } | null;
  book: Entry[];
}

/** The reveal, in seconds after it starts: hands up, one sticker after the other, the flash, the award. */
export function beats(votes: number, claims: number, live: boolean) {
  const hands = live ? 0 : claims ? 1.3 : 0.5, gap = 0.21;
  const vote = (i: number) => (live ? 0 : hands + 0.2 + i * gap + (i === votes - 1 && votes > 1 ? 0.5 : 0));
  const flash = live ? 0.1 : vote(Math.max(0, votes - 1)) + 0.55, award = flash + 1.5;
  return { hands, vote, flash, award, end: award + 2.7 };
}
/** One entry of the closing spread after the other. */
export const ENTRY = 0.62, SPREAD = (players: number) => 1 + players * ENTRY + 2.4;

/** For everybody who never won a page. Each one is true. */
const HONOURS = {
  crowd: 'Reads This Room Like a Book', self: 'Knows Exactly Who They Are', bold: 'Never Short of Confidence', runner: 'So Close, Every Single Time',
  quick: 'Fastest Sticker in School', slow: 'Took Every Question Seriously', fair: 'A Vote for Everybody', enigma: 'International Mystery', modest: 'Modest to the Last Page', here: 'Perfect Attendance',
} as const;

interface Kid { step: 'vote' | 'claim' | 'done'; pose: Stunt | null; /** when the photo last clicked, or the vote went in */ snap: number; vote: Pid | null; claim: boolean | null; stars: number; right: number; crowd: number; bold: number; got: number; second: number; wait: number; for: Set<Pid>; plan: { vote: number; claim: number; swing: number; pose: number }; nerve: number }

export default defineLogic<State>({
  create(ctx) {
    const { rng, ids } = ctx, n = ids.length, titles = rng.sample(ctx.stock(MOST_LIKELY), PAGES), prize = boast(n);
    const strip = (t: string) => t.replace(/^Most likely to /, '');
    const state: State = { page: { no: 1, text: strip(titles[0]!.text), live: false }, ph: 'ask', at: 0, done: [], votes: [], claims: [], pose: {}, out: null, book: [] };
    const kids = new Map<Pid, Kid>(ids.map((pid) => [pid, { step: 'vote', pose: null, snap: -9, vote: null, claim: null, stars: 0, right: 0, crowd: 0, bold: 0, got: 0, second: 0, wait: 0, for: new Set(), plan: { vote: 0, claim: 0, swing: 0, pose: 0 }, nerve: rng.range(-0.12, 0.2) }]));
    const kid = (pid: Pid) => kids.get(pid)!;
    const won: Record<Pid, string[]> = Object.fromEntries(ids.map((pid) => [pid, []]));
    /** What the room thinks of each player on this page. Computer players see it through more or less fog. */
    let image: Record<Pid, number> = {};
    let ends = 0, over = false;

    /* ---------------------------------------------------------- phones */

    const faces = (pid: Pid) => ids.filter((q) => q !== pid).map((q) => { const p = ctx.player(q); return { id: q, label: p.name, char: p.char, color: p.color }; });
    const ballot = (pid: Pid): ControllerSpec => ({ kind: 'choice', key: `v${state.page.no}`, layout: 'grid', prompt: `Most likely to ${state.page.text}`, options: faces(pid), endsAt: ends });
    const mirror = (pid: Pid): ControllerSpec => {
      const k = kid(pid), x = state.page.live ? 2 : 1;
      return {
        kind: 'choice', key: `c${state.page.no}`, layout: 'big', changeable: true, endsAt: ends, prompt: state.page.live ? `Most likely to ${state.page.text}. Will it be you?` : 'Will the others pick you?', picked: k.claim === null ? [] : [k.claim ? 'yes' : 'no'],
        options: [{ id: 'yes', label: 'That’s me', sub: `${prize * x} stars if right`, color: '#ffd35a' }, { id: 'no', label: 'Not me', sub: `${MODEST * x} ${x > 1 ? 'stars' : 'star'} if right`, color: '#8ff0d4' }],
      };
    };
    /** Both questions answered: the class photo on the TV is theirs to play with until the others are done. */
    const studio = (pid: Pid): ControllerSpec => ({ kind: 'choice', key: `s${state.page.no}`, layout: 'grid', changeable: true, title: 'Strike a pose', prompt: 'Your photo is live.', options: STUNTS.map(([id, label, icon]) => ({ id, label, icon })), picked: state.pose[pid] ? [state.pose[pid]!] : [], endsAt: ends });
    const live = (pid: Pid): ControllerSpec => ({ kind: 'choice', key: 'live', layout: 'grid', changeable: true, title: 'Votes stick live', prompt: `Most likely to ${state.page.text}`, options: faces(pid), picked: kid(pid).vote ? [kid(pid).vote!] : [], endsAt: ends });
    const show = (pid: Pid) => ctx.control(pid, state.ph === 'live' ? live(pid) : kid(pid).step === 'vote' ? ballot(pid) : kid(pid).step === 'claim' ? mirror(pid) : studio(pid));
    const hud = (timer: number | null = null) => ctx.hud({ label: state.ph === 'spread' ? 'Class of tonight' : `Page ${state.page.no}/${PAGES}`, timer, scores: Object.fromEntries(ids.map((pid) => [pid, kid(pid).stars])) });

    /* ---------------------------------------------------------- pages */

    function open(no: number) {
      const last = no === PAGES;
      Object.assign(state, { page: { no, text: strip(titles[no - 1]!.text), live: last }, ph: last ? 'dare' : 'ask', at: ctx.time, done: [], votes: [], claims: [], pose: {}, out: null });
      ends = ctx.time + (last ? DARE : ASK) * ctx.patience + (no > 1 ? 0.7 : 0);
      const obvious = rng.chance(0.65) ? rng.pick(ids) : null; // some pages have somebody's name all over them
      image = Object.fromEntries(ids.map((pid) => [pid, rng.next() * 0.8 + (pid === obvious ? 0.4 : 0) - won[pid]!.length * 0.14]));
      for (const pid of ids) {
        const k = kid(pid), slow = 1 - ctx.skill(pid), think = (no > 1 ? 1.7 : 2.4) + rng.range(0, 2.4) + slow;
        Object.assign(k, { step: last ? 'claim' : 'vote', vote: null, claim: null, plan: { vote: ctx.time + think, claim: ctx.time + think + rng.range(0.6, 1.5), swing: 0, pose: ctx.time + think + rng.range(2.2, 4) } });
        show(pid);
      }
      if (no > 1) { ctx.sfx('page'); ctx.after(0.55, () => ctx.sfx('pencil', { vol: 0.7 })); } else ctx.sfx('pencil', { vol: 0.7 });
      if (last) ctx.after(0.9, () => { ctx.banner('LAST PAGE: DOUBLE STARS', { sub: 'Next, votes stick live.', color: '#ffd35a', sec: 1.7 }); ctx.sfx('sting_reveal', { vol: 0.7 }); });
      hud();
    }

    function finished(pid: Pid) {
      const k = kid(pid);
      if (!state.done.includes(pid)) { state.done = [...state.done, pid]; k.wait += ctx.time - state.at; ctx.sfx('peel', { vol: 0.45, rate: 0.95 + state.done.length * 0.05 }); }
      const left = n - state.done.length;
      if (!left) ends = Math.min(ends, ctx.time + 0.5);
      else if (left <= Math.max(1, Math.floor(n / 4)) && ends > ctx.time + HURRY * ctx.patience) {
        // Most of the class is waiting: the clock runs a little faster for the rest.
        ends = ctx.time + HURRY * ctx.patience;
        for (const q of ids) show(q);
      }
    }

    function goLive() {
      state.ph = 'live'; state.at = ctx.time; state.claims = ids.filter((pid) => kid(pid).claim); state.done = [];
      ends = ctx.time + LIVE * ctx.patience;
      ctx.sfx('reveal'); if (state.claims.length) ctx.after(0.3, () => ctx.sfx('ooh', { vol: 0.8 }));
      for (const pid of ids) { kid(pid).plan.swing = ctx.time + rng.range(1, 3.4); show(pid); }
      ctx.after(Math.max(0, ends - ctx.time - 3), () => ctx.sfx('drumroll', { vol: 0.7 }));
    }

    function reveal() {
      const isLive = state.page.live;
      const votes = ids.filter((pid) => kid(pid).vote).map((pid): [Pid, Pid] => [pid, kid(pid).vote!]), claims = ids.filter((pid) => kid(pid).claim), tally: Record<Pid, number> = {};
      for (const [, to] of votes) tally[to] = (tally[to] ?? 0) + 1;
      const top = Math.max(0, ...Object.values(tally));
      let win = ids.filter((pid) => top > 0 && tally[pid] === top);
      if (top === 1 && win.length > 2) win = []; // everybody named somebody else: there is no crowd to vote with
      const pts: Record<Pid, number> = {}, x = isLive ? 2 : 1;
      for (const pid of ids) {
        const k = kid(pid), mine = win.includes(pid); let p = 0;
        if (k.vote && win.includes(k.vote)) { p += CROWD * x; k.crowd++; k.right++; }
        if (k.claim !== null && k.claim === mine) { p += (mine ? prize : MODEST) * x; k.right++; }
        if (k.claim) k.bold++;
        if (k.vote) k.for.add(k.vote);
        k.got += tally[pid] ?? 0; if (!mine && (tally[pid] ?? 0) === top - 1 && top > 1) k.second++;
        if (mine) won[pid]!.push(titles[state.page.no - 1]!.award);
        pts[pid] = p;
      }
      // The sticker that settles it comes last.
      const order = isLive ? votes : rng.shuffle(votes), key = order.findIndex(([, to]) => win.includes(to));
      if (!isLive && key >= 0) order.push(order.splice(key, 1)[0]!);
      Object.assign(state, { ph: 'show', at: ctx.time, votes: order, claims, out: { win, award: titles[state.page.no - 1]!.award, pts } });
      const b = beats(order.length, claims.length, isLive);
      ctx.control('all', { kind: 'info', icon: 'eye', title: 'Eyes on the TV' });
      hud();
      if (!isLive) {
        if (claims.length) { ctx.sfx('reveal', { vol: 0.8 }); ctx.after(0.35, () => ctx.sfx('laugh', { vol: 0.45 })); }
        order.forEach((_, i) => ctx.after(b.vote(i), () => ctx.sfx('stamp', { vol: 0.55, rate: 0.9 + i * 0.05 })));
        if (order.length > 2) ctx.after(b.vote(order.length - 1) - 0.45, () => ctx.sfx('gasp', { vol: 0.4 }));
      }
      ctx.after(b.flash, () => {
        ctx.sfx('camera'); ctx.emit('flash', {});
        for (const pid of ids) kid(pid).stars += pts[pid]!;
        hud();
        const hit = claims.some((pid) => win.includes(pid)), miss = claims.some((pid) => !win.includes(pid));
        if (hit) ctx.sfx('cheer', { vol: 0.8 }); else if (miss) ctx.sfx('aww', { vol: 0.7 }); else ctx.sfx(win.length ? 'ooh' : 'record_scratch', { vol: 0.6 });
        for (const pid of ids) ctx.buzz(pid, pts[pid]! >= prize ? 'win' : pts[pid]! ? 'tick' : 'lose');
      });
      ctx.after(b.award, () => {
        ctx.sfx(win.length ? 'crown' : 'shield', { vol: 0.8 }); if (win.length) ctx.sfx('applause', { vol: 0.55 });
        for (const pid of ids) {
          const p = pts[pid]!, mine = win.includes(pid), k = kid(pid);
          ctx.control(pid, { kind: 'info', tone: p ? 'good' : 'calm', icon: mine ? 'crown' : 'star', title: p ? `+${p} ${p === 1 ? 'star' : 'stars'}` : 'No stars this time', body: mine ? (k.claim ? 'You called it.' : 'You did not see that coming.') : k.claim ? 'Bold. Points for posture.' : p >= CROWD ? 'You know this crowd.' : 'The crowd saw it differently.' });
        }
      });
      ctx.after(b.end, () => (state.page.no < PAGES ? open(state.page.no + 1) : spread()));
    }

    /* ---------------------------------------------------------- the closing spread */

    function honours() {
      const free = new Set(ids.filter((pid) => !won[pid]!.length)), given: Partial<Record<Pid, string>> = {};
      const give = (text: string, worth: (k: Kid) => number, least: number) => {
        let best: Pid | null = null, top = least - 1e-6;
        for (const pid of free) { const w = worth(kid(pid)); if (w > top) { top = w; best = pid; } }
        if (best) { given[best] = text; free.delete(best); }
      };
      give(HONOURS.crowd, (k) => k.crowd, 4); give(HONOURS.runner, (k) => k.second, 2); give(HONOURS.bold, (k) => k.bold, 3); give(HONOURS.enigma, (k) => -k.got, 0); give(HONOURS.self, (k) => k.right - k.crowd, 5);
      give(HONOURS.fair, (k) => k.for.size, Math.min(5, n - 1)); give(HONOURS.quick, (k) => (k.for.size ? 1 / (1 + k.wait) : 0), 0.02); give(HONOURS.slow, (k) => k.wait, 1); give(HONOURS.modest, (k) => -k.bold, 0);
      for (const pid of free) given[pid] = HONOURS.here;
      return given;
    }

    function spread() {
      const extra = honours();
      Object.assign(state, { ph: 'spread', at: ctx.time, book: ids.map((pid) => ({ id: pid, award: won[pid]!.at(-1) ?? extra[pid]!, more: Math.max(0, won[pid]!.length - 1) })) });
      state.pose = Object.fromEntries(ids.filter((pid) => kid(pid).pose).map((pid) => [pid, kid(pid).pose!]));
      ctx.sfx('page'); hud();
      ctx.control('all', { kind: 'info', icon: 'star', title: 'Class of tonight', body: 'Eyes on the TV.' });
      ids.forEach((pid, i) => ctx.after(1 + i * ENTRY, () => {
        ctx.sfx('camera', { vol: 0.45, rate: 0.95 + i * 0.03 });
        ctx.control(pid, { kind: 'info', tone: 'good', icon: 'crown', title: won[pid]!.at(-1) ?? extra[pid]!, body: 'That is your page. Frame it.' });
      }));
      ctx.after(SPREAD(n), end);
    }

    function end() {
      if (over) return;
      over = true;
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const pid of ids) {
        const k = kid(pid);
        scores[pid] = k.stars + k.right * 0.02 + Math.max(0, 0.01 - k.wait * 0.0001); // equal stars: more right calls, then the quicker hand
        display[pid] = `${k.stars} ${k.stars === 1 ? 'star' : 'stars'}`;
        stats[pid] = { votes: k.got, correct: k.right };
      }
      // A third of the evenings end level on stars: say out loud what decided it.
      const [a, b] = [...ids].sort((p, q) => scores[q]! - scores[p]!).map(kid);
      if (a && b && a.stars && a.stars === b.stars && a !== b) ctx.emit('level', { text: a.right > b.right ? `Level on stars, but ${a.right} right calls to ${b.right}` : 'Level on stars, but the quicker hand' });
      ctx.finish({ scores, display, stats, unit: 'stars' }, { outro: 5.5, banner: '' });
      ctx.sfx('fanfare_small'); ctx.sfx('cheer_big', { vol: 0.8 });
    }

    /* ---------------------------------------------------------- answers */

    function choose(pid: Pid, v: string) {
      const k = kid(pid);
      if (state.ph === 'live') {
        if (k.vote === v || v === pid) return;
        k.vote = v; state.votes = [...state.votes.filter(([who]) => who !== pid), [pid, v]];
        ctx.sfx('stamp', { vol: 0.5, rate: rng.range(0.92, 1.12) }); show(pid); return;
      }
      if (state.ph !== 'ask' && state.ph !== 'dare') return;
      if (k.step === 'done') {
        const stunt = STUNTS.find(([id]) => id === v)?.[0]; if (!stunt || state.pose[pid] === stunt) return;
        k.pose = stunt; state.pose = { ...state.pose, [pid]: stunt };
        if (ctx.time - k.snap > 0.4) { k.snap = ctx.time; ctx.sfx('camera', { vol: 0.28, rate: rng.range(1, 1.2) }); }
        show(pid); return;
      }
      if (k.step === 'vote') { if (!ids.includes(v)) return; k.vote = v; k.step = 'claim'; k.snap = ctx.time; show(pid); return; }
      if (ctx.time - k.snap < 0.35) { show(pid); return; } // the second half of a double tap on a face
      if (v !== 'yes' && v !== 'no') return;
      k.claim = v === 'yes'; k.step = 'done'; finished(pid); show(pid);
    }

    /** Who this computer player thinks the page is about; the sharper ones see what the room sees. */
    const guess = (pid: Pid, self: boolean, blur = 0) => {
      const fog = 0.08 + blur + (1 - ctx.skill(pid)) * 0.42; let best = ids[0]!, top = -9;
      for (const q of ids) { if (q === pid && !self) continue; const v = image[q]! + rng.range(-fog, fog) + (q === pid ? kid(pid).nerve : 0); if (v > top) { top = v; best = q; } }
      return best;
    };
    function swing(pid: Pid) {
      const k = kid(pid), sharp = ctx.skill(pid), tally: Record<Pid, number> = {}, t = ctx.time;
      k.plan.swing = t + rng.range(1.3, 3.6) - sharp * 0.6;
      if (!k.vote) { choose(pid, guess(pid, false, 0.3)); return; }
      for (const [, to] of state.votes) tally[to] = (tally[to] ?? 0) + 1;
      const rank = ids.filter((q) => q !== pid).sort((a, b) => (tally[b] ?? 0) - (tally[a] ?? 0) || image[b]! - image[a]!), lead = rank[0]!;
      const spite = state.claims.includes(lead) && !state.claims.includes(pid) && rng.chance(0.4); // sometimes spoiling it is more fun
      if (k.vote !== lead && rng.chance(ends - t < 4 ? 0.35 + sharp * 0.4 : 0.1 + sharp * 0.2)) choose(pid, spite && rank[1] ? rank[1] : lead);
    }

    open(1);
    return {
      state,
      tick() {
        if (over || state.ph === 'show' || state.ph === 'spread') return;
        const left = ends - ctx.time;
        hud(state.done.length === n ? null : Math.max(0, Math.ceil(left)));
        if (left > 0) return;
        if (state.ph === 'dare') goLive(); else reveal();
      },
      onAction(pid, a) { if (a.k === 'choice' && !over) choose(pid, a.v[0]!); },
      bot(pid, pad: BotPad) {
        const k = kid(pid), t = ctx.time;
        if (state.ph === 'live') { if (t >= k.plan.swing && ends - t > 0.25) swing(pid); return; }
        if (state.ph !== 'ask' && state.ph !== 'dare') return;
        if (k.step === 'vote' && t >= k.plan.vote) pad.act({ k: 'choice', v: [guess(pid, false)] });
        else if (k.step === 'claim' && t >= k.plan.claim) pad.act({ k: 'choice', v: [guess(pid, true) === pid ? 'yes' : 'no'] });
        else if (k.step === 'done' && t >= k.plan.pose) { k.plan.pose = t + rng.range(1.8, 5); pad.act({ k: 'choice', v: [rng.pick(STUNTS)[0]] }); }
      },
      timeout: () => { over = true; return { scores: Object.fromEntries(ids.map((pid) => [pid, kid(pid).stars])) }; },
    };
  },
});
