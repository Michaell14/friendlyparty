import { defineLogic, type Pid } from '@/shared/types';
import { clamp } from '@/shared/math';

export const RUNS = 4;
/** Rooms to the end of the tunnel. Whoever gets that far shares the hoard and walks out of the back door. */
export const DEPTH = 8;
export const CROWN = 10;
/** Monster numbers used by the view for pictures and names. The dragon only lives in the last dungeon. */
export const MONSTERS = ['Mimic', 'Slime', 'Spider', 'Bone Knight', 'Dragon'] as const;
export const DRAGON = 4;
/** Seconds each phase lasts; the view times its animation with these. */
export const SEC = { camp: 2.2, enter: 1.25, walk: 0.9, loot: 1, monster: 1.15, sign: 0.55, tell: 1.15, bust: 2.5, hoard: 2.8 } as const;
/** Seconds to decide at the first question of each run; every further question is a little shorter. */
const PICK = [5.5, 5, 4.6, 4.2], COPIES = 3, LOOT_CARDS = 5, LAST_LOOT = 8;
/** An answer given at the last moment still counts, although it needs a moment to get here. */
const GRACE = 0.2;
/** Until the first monster shows up there is nothing to decide: everybody can hop, and one coin jumps out of the chest for the quickest.
 *  Seconds since the lid went up; `take` is how long a close finish stays open. */
export const LOOSE = { from: 0.46, to: 1.3, show: 1.45, take: 0.1, late: 0.45 } as const;
/** A hop is shorter than the time before the coin, so whoever keeps hammering always lands in between. */
export const HOP = 0.34;

export interface Goblin {
  id: Pid;
  at: 'in' | 'home' | 'bust';
  /** Coins carried on this run, and coins that are safe. */
  sack: number;
  bank: number;
  /** Has chosen (what stays secret until `sign`). */
  ready: boolean;
  sign: '' | 'go' | 'home';
  crown: boolean;
}
export interface Room { k: 'loot' | 'monster' | 'hoard'; v: number; /** coins still on the floor */ left: number; crown: boolean }
export interface State {
  run: number;
  phase: 'camp' | 'walk' | 'show' | 'pick' | 'tell' | 'bust' | 'over';
  /** Game time at which the phase began. */
  at: number;
  rooms: Room[];
  /** Chance in percent that the next door ends the run, shown while people choose. */
  risk: number;
  /** Monsters met on this run. Meeting one of them again ends it. */
  seen: number[];
  kinds: number[];
  crew: Goblin[];
}

interface Card { k: 'loot' | 'monster'; v: number }
interface Mind { bold: number; pace: number; at: number; rooms: number; slow: number; want: 'go' | 'home' | 'loot' | 'monster' | null; choice: string | null; busts: number; best: number; bets: number; /** on the ground again at this time, and when a bot presses next */ air: number; press: number }

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.players.length;
    const state: State = {
      run: 0, phase: 'camp', at: 0, rooms: [], risk: 0, seen: [], kinds: [],
      crew: ctx.ids.map((id) => ({ id, at: 'in', sack: 0, bank: 0, ready: false, sign: '', crown: false })),
    };
    const minds = new Map<Pid, Mind>(ctx.ids.map((id) => [id, { bold: clamp(ctx.rng.gauss() * 0.16, -0.3, 0.34), pace: ctx.rng.range(0.6, 1.25), at: 0, rooms: 0, slow: 0, want: null, choice: null, busts: 0, best: 0, bets: 0, air: 0, press: 0 }]));
    let deck: Card[] = [], crownRoom = 0, next = 0, asked = 0, closing = false;
    /** What the big key does right now: hop (those in the cave), laugh, or sigh at somebody else's hoard (those at home). */
    let key: '' | 'hop' | 'laugh' | 'sigh' = '', /** bets can be changed until the door opens */ betting = false, loose = -1, noise = 0, grabs: { id: Pid; at: number }[] = [];

    const worth = () => (state.run === RUNS - 1 ? 2 : 1);
    const inside = () => state.crew.filter((c) => c.at === 'in');
    const floor = () => state.rooms.reduce((a, r) => a + r.left, 0);
    const crownHere = () => state.rooms.some((r) => r.crown);
    const room = () => state.rooms[state.rooms.length - 1];
    /** Chance that the next door ends the run. */
    const risk = () => deck.filter((c) => c.k === 'monster' && state.seen.includes(c.v)).length / Math.max(1, deck.length);

    function go(phase: State['phase'], sec: number) { state.phase = phase; state.at = Math.round(ctx.time * 100) / 100; next = ctx.time + sec; }
    function info(who: Pid[], icon: string, title: string, body: string, tone: 'good' | 'bad' | 'calm' = 'calm') { ctx.control(who, { kind: 'info', icon, title, body, tone }); }
    function hud() { ctx.hud({ scores: Object.fromEntries(state.crew.map((c) => [c.id, c.bank])), label: `Run ${state.run + 1}/${RUNS}` }); }

    /** Five treasures and three of each monster. The first room always pays, and by the third one something has moved in the dark.
     *  The dragon's lair is richer: more treasure, and two sure rooms, so that the last run is worth a fright. */
    function shuffleDeck() {
      const last = state.run === RUNS - 1;
      state.kinds = last ? [0, 1, 2, DRAGON] : [0, 1, 2, 3];
      const loot: Card[] = Array.from({ length: last ? LAST_LOOT : LOOT_CARDS }, () => ({ k: 'loot', v: 0 }));
      const mon: Card[] = ctx.rng.shuffle(state.kinds.flatMap((v) => Array.from({ length: COPIES }, (): Card => ({ k: 'monster', v }))));
      deck = [loot.pop()!];
      if (last || ctx.rng.chance(0.35)) deck.push(loot.pop()!);
      deck.push(mon.pop()!);
      deck.push(...ctx.rng.shuffle([...loot, ...mon]));
      crownRoom = state.run ? ctx.rng.int(1, 4) : 0;
    }

    function startRun(run: number) {
      state.run = run; state.rooms = []; state.seen = []; asked = 0;
      for (const c of state.crew) Object.assign(c, { at: 'in', sack: 0, ready: false, sign: '', crown: false });
      shuffleDeck(); hud();
      const last = run === RUNS - 1;
      if (!run) info(ctx.ids, 'coin', 'Run 1', 'In you go. Stay close.');
      key = '';
      if (run) ctx.sfx('horn', { vol: 0.5 });
      if (run) ctx.banner(last ? 'THE DRAGON’S LAIR' : `RUN ${run + 1}`, { sub: last ? 'Everything counts double' : run === 1 ? 'New: a crown for anyone who leaves alone' : 'Deeper this time?', color: last ? '#ff7a3c' : '#ffcf3f', sec: 1.7 });
      go('camp', SEC.camp);
    }

    function walk() {
      ctx.sfx('crank', { vol: 0.7 });
      for (const c of state.crew) { if (c.at === 'in') c.ready = false; c.sign = ''; }
      go('walk', state.rooms.length ? SEC.walk : SEC.enter);
    }

    function enter() {
      const crew = inside(), depth = state.rooms.length + 1, base = (n + 4) / 2;
      for (const c of crew) minds.get(c.id)!.rooms++;
      if (depth >= DEPTH) {
        const v = Math.round(base * 7) * worth(), each = Math.floor(v / crew.length);
        state.rooms.push({ k: 'hoard', v, left: v - each * crew.length, crown: false });
        for (const c of crew) { c.sack += each; c.bank += c.sack; note(c); }
        ctx.sfx('fanfare_big'); ctx.sfx('coin_many');
        ctx.emit('loot', { each, v }); ctx.buzz(crew.map((c) => c.id), 'win');
        key = 'sigh'; ctx.control(crew.map((c) => c.id), { kind: 'tap', label: 'HOP', title: 'You found the hoard', note: 'All of it is yours' });
        ctx.control(state.crew.filter((c) => c.at === 'home').map((c) => c.id), { kind: 'tap', label: 'SIGH', title: 'They found the hoard' });
        hud(); go('show', SEC.hoard);
        return;
      }
      const card = deck.shift()!;
      if (card.k === 'loot') {
        // Deeper rooms hold more, and never a number that splits evenly by design: crumbs on the floor are part of the game.
        const v = Math.round(base * ctx.rng.range(1.9, 3.7) * (1 + (depth - 1) * 0.13)) * worth(), each = Math.floor(v / crew.length);
        state.rooms.push({ k: 'loot', v, left: v - each * crew.length, crown: false });
        for (const c of crew) c.sack += each;
        ctx.sfx('chest'); ctx.sfx('coin_many', { vol: 0.8 });
        ctx.emit('loot', { each, v }); ctx.buzz(crew.map((c) => c.id), 'tick');
      } else {
        const again = state.seen.includes(card.v), first = !state.seen.length;
        state.rooms.push({ k: 'monster', v: card.v, left: 0, crown: false });
        if (again) return caught(card.v);
        state.seen.push(card.v);
        ctx.sfx(card.v === DRAGON ? 'snore' : 'monster', { rate: [1.25, 0.8, 1.5, 1, 0.8][card.v] }); ctx.sfx('gasp', { vol: 0.7 });
        ctx.emit('spot', { m: card.v }); ctx.buzz(crew.map((c) => c.id), 'hit');
        if (first) { key = ''; info(crew.map((c) => c.id), 'eye', `${card.v === DRAGON ? 'The' : 'A'} ${MONSTERS[card.v]}`, 'Once is fine. Twice is not.'); }
      }
      if (depth === crownRoom + 1 && crownRoom) { room()!.crown = true; ctx.sfx('sparkle'); }
      for (const [id, hit] of settleBets()) if (hit) info([id], 'gem', 'You called it', `${worth() === 1 ? 'One more coin' : 'Two more coins'} for you.`, 'good'); else info([id], card.k === 'loot' ? 'coin' : 'eye', card.k === 'loot' ? 'They found gold' : 'They found teeth', 'The next door is already waiting.');
      // Nothing seen yet, so nothing to decide: one coin is up for grabs instead.
      const free = card.k === 'loot' && !state.seen.length; if (free) { loose = ctx.time; grabs = []; ctx.emit('loose'); }
      go('show', free ? LOOSE.show : card.k === 'loot' ? SEC.loot : SEC.monster);
    }

    /** Small noises of many thumbs: a few of them are funny, all of them are a headache. */
    function noisy(name: 'jump' | 'laugh' | 'aww', id: Pid, vol: number) { if (ctx.time < noise) return; noise = ctx.time + (name === 'jump' ? 0.09 : 0.45); ctx.sfx(name, { vol, rate: 0.9 + ctx.player(id).slot * 0.06 }); }
    function press(c: Goblin) {
      const m = minds.get(c.id)!;
      if (ctx.time < m.air) return;
      if (key !== 'laugh' && c.at === 'in') {
        // Hopping before the coin does means being in the air when it counts: watching the chest beats hammering the key.
        const t = ctx.time - loose, early = loose >= 0 && t < LOOSE.from;
        m.air = early ? loose + LOOSE.from + LOOSE.late : ctx.time + HOP; ctx.emit('hop', { id: c.id, early }); noisy('jump', c.id, 0.22);
        if (loose >= 0 && t >= LOOSE.from && t < LOOSE.to) grabs.push({ id: c.id, at: ctx.pad(c.id).aAt });
      } else if (c.at === 'home') { m.air = ctx.time + 0.3; const sigh = key === 'sigh'; ctx.emit('ha', { id: c.id, t: sigh ? 'AW' : 'HA' }); noisy(sigh ? 'aww' : 'laugh', c.id, 0.3); }
    }
    /** The quickest hop gets the loose coin. Nobody? Then it lies there for whoever runs home first. */
    function looseCoin() {
      if (loose < 0) return;
      const quick = grabs.reduce<{ id: Pid; at: number } | null>((a, b) => (!a || b.at < a.at ? b : a), null);
      if (quick && ctx.time - quick.at >= LOOSE.take) {
        const c = state.crew.find((x) => x.id === quick.id)!; c.sack += worth(); loose = -1;
        ctx.emit('catch', { id: c.id, n: worth() }); ctx.sfx('coin'); ctx.buzz(c.id, 'win'); next = Math.max(state.at + SEC.loot, ctx.time + 0.4);
      } else if (!quick && ctx.time - loose >= LOOSE.to) { loose = -1; room()!.left += worth(); ctx.sfx('drop', { vol: 0.4 }); }
    }

    function caught(m: number) {
      const bets = settleBets(), crew = inside(), safe = state.crew.filter((c) => c.at === 'home').map((c) => c.id);
      key = 'laugh';
      for (const id of safe) ctx.control(id, { kind: 'tap', label: 'LAUGH', title: bets.get(id) ? 'You called it' : 'Good thing you left' });
      for (const c of crew) { c.at = 'bust'; minds.get(c.id)!.busts++; }
      ctx.emit('bust', { m, ids: crew.map((c) => c.id) });
      ctx.sfx('record_scratch'); ctx.sfx(m === DRAGON ? 'monster_big' : 'sting_bad');
      ctx.buzz(crew.map((c) => c.id), 'lose');
      info(crew.map((c) => c.id), 'skull', `The ${MONSTERS[m]} again`, 'Your loot from this run is gone. What you banked is safe.', 'bad');
      go('bust', SEC.bust);
    }

    function openPick() {
      const crew = inside(), sec = Math.max(3.2, PICK[state.run]! - 0.5 * asked++) * ctx.patience, crumbs = floor();
      closing = false; betting = true; state.risk = Math.round(risk() * 100);
      for (const c of state.crew) { const m = minds.get(c.id)!; c.ready = false; m.choice = null; m.want = null; m.at = ctx.time + m.pace * ctx.rng.range(0.7, 1.9); }
      go('pick', sec + GRACE);
      const no = `${state.run}.${state.rooms.length}`, endsAt = ctx.time + sec;
      for (const c of crew) ctx.control(c.id, {
        kind: 'choice', key: no, endsAt, layout: 'big', changeable: true, title: `${c.sack} ${c.sack === 1 ? 'coin' : 'coins'} in your sack`, note: 'No answer means you run home.',
        options: [
          { id: 'go', label: 'Deeper', sub: `Share the next room. Risk ${state.risk}%`, icon: 'right', color: '#35d07f' },
          { id: 'home', label: 'Run home', sub: crownHere() ? 'Keep it all. Alone: crown too' : crumbs ? `Keep it, plus ${crumbs} on the way` : 'Keep what you carry', icon: 'home', color: '#ffd60a' },
        ],
      });
      const out = state.crew.filter((c) => c.at !== 'in').map((c) => c.id);
      if (out.length) ctx.control(out, {
        kind: 'choice', key: `b${no}`, endsAt: endsAt + GRACE + SEC.tell + SEC.walk, layout: 'big', changeable: true, title: 'You are safe. Care for a bet?', note: `Guess right for ${worth()} more ${worth() === 1 ? 'coin' : 'coins'}.`,
        options: [{ id: 'loot', label: 'Treasure', sub: 'They find gold next', icon: 'gem', color: '#12d6df' }, { id: 'monster', label: 'Trouble', sub: 'They find teeth next', icon: 'skull', color: '#f53d9b' }],
      });
    }

    /** Who of those at home was right about the door. */
    function settleBets() {
      const k = room()!.k, out = new Map<Pid, boolean>();
      for (const c of state.crew) {
        const m = minds.get(c.id)!;
        if (c.at === 'in') continue;
        const hit = m.choice === k; out.set(c.id, hit); c.ready = false; m.choice = null;
        if (hit) { c.bank += worth(); m.bets++; ctx.emit('bet', { id: c.id }); }
      }
      betting = false; hud();
      return out;
    }

    function closePick() {
      const crew = inside();
      for (const c of crew) { c.sign = minds.get(c.id)!.choice === 'go' ? 'go' : 'home'; c.ready = true; }
      ctx.sfx('drumroll', { vol: 0.6, rate: 1.6 });
      info(crew.map((c) => c.id), 'eye', 'Signs up', 'Who runs and who stays?');
      go('tell', SEC.tell);
      ctx.after(SEC.sign, leave);
    }

    const note = (c: Goblin) => { const m = minds.get(c.id)!; m.best = Math.max(m.best, c.sack); };
    function leave() {
      const out = state.crew.filter((c) => c.at === 'in' && c.sign === 'home'), stay = state.crew.filter((c) => c.at === 'in' && c.sign === 'go');
      ctx.sfx(out.length ? 'dash' : 'ooh');
      if (stay.length) info(stay.map((c) => c.id), 'eye', out.length ? `${stay.length} still inside` : 'Nobody blinked', stay.length === 1 ? 'Just you and the dark. The next room is all yours.' : 'The next room is split between you.');
      if (!out.length) return;
      const lone = out.length === 1, crumbs = floor(), each = Math.floor(crumbs / out.length);
      // Crumbs are swept up from the entrance inward; what does not split stays where it was.
      let taken = each * out.length;
      for (const r of state.rooms) { const t = Math.min(r.left, taken); r.left -= t; taken -= t; }
      const crown = lone && crownHere();
      for (const c of out) {
        c.sack += each;
        if (crown) { c.sack += CROWN * worth(); c.crown = true; for (const r of state.rooms) r.crown = false; }
        c.bank += c.sack; note(c);
        c.at = 'home'; c.ready = false;
        info([c.id], crown ? 'crown' : 'home', crown ? 'The crown is yours' : 'Home safe', `${c.sack} more in the bank.`, 'good');
      }
      ctx.emit('leave', { ids: out.map((c) => c.id), haul: out.map((c) => c.sack), crown });
      ctx.sfx(crown ? 'crown' : 'coin'); if (crown) ctx.sfx('fanfare_small');
      ctx.buzz(out.map((c) => c.id), 'win');
      hud();
    }

    function runOver() {
      if (state.run + 1 < RUNS) return startRun(state.run + 1);
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const c of state.crew) {
        const m = minds.get(c.id)!;
        // Equal banks: the biggest single haul wins, then whoever dared to see more rooms, then the quicker mind.
        scores[c.id] = c.bank + m.best / 1000 + m.rooms / 1e5 - m.slow / 1e8;
        display[c.id] = `${c.bank} ${c.bank === 1 ? 'coin' : 'coins'}`;
        stats[c.id] = { coins: c.bank, falls: m.busts, correct: m.bets };
      }
      go('over', 99); key = '';
      info(state.crew.filter((c) => c.at !== 'bust').map((c) => c.id), 'coin', 'The cave is closed', 'Now we count.');
      ctx.sfx('cheer_big');
      ctx.finish({ scores, display, stats }, { outro: 4.2 });
    }

    startRun(0);

    return {
      state,
      tick() {
        if (ctx.finished) return;
        if (!key && state.phase === 'camp') { key = 'hop'; ctx.control('all', { kind: 'tap', label: 'HOP', title: state.run === RUNS - 1 ? 'Everything counts double' : `Run ${state.run + 1}`, note: 'Hop for the loose coin' }); }
        if (key) for (const c of state.crew) if (ctx.pad(c.id).aDown) press(c);
        looseCoin();
        const left = next - ctx.time;
        if (state.phase === 'pick') {
          ctx.hud({ timer: Math.max(0, Math.ceil(left - GRACE)) });
          if (!closing && inside().every((c) => c.ready)) { closing = true; next = Math.min(next, ctx.time + 0.45); }
        } else ctx.hud({ timer: null });
        if (ctx.time < next) return;
        switch (state.phase) {
          case 'camp': walk(); break;
          case 'walk': enter(); break;
          case 'show':
            if (room()!.k === 'hoard') runOver();
            // Nothing seen yet means nothing to lose: no question, just walk on.
            else if (!state.seen.length || state.rooms.length === DEPTH - 1) walk(); // the last door hides no teeth
            else openPick();
            break;
          case 'pick': closePick(); break;
          case 'tell': if (inside().length) walk(); else runOver(); break;
          case 'bust': runOver(); break;
        }
      },
      onAction(pid, a) {
        if (a.k !== 'choice') return;
        const c = state.crew.find((x) => x.id === pid)!;
        if (c.at === 'in' ? state.phase !== 'pick' : !betting) return;
        const m = minds.get(pid)!;
        m.choice = a.v[0]!;
        if (!c.ready) { c.ready = true; m.slow += ctx.time - state.at; ctx.sfx('answer_lock', { vol: 0.35 }); }
      },
      bot(pid, pad) {
        const m = minds.get(pid)!, c = state.crew.find((x) => x.id === pid)!;
        if (key) {
          // Sees the coin, thinks about it, hops. In between for no reason at all.
          const seen = loose >= 0 && m.at < loose; if (seen) { m.at = loose; m.press = loose + LOOSE.from + ctx.rng.range(0.16, 0.5) + (1 - ctx.skill(pid)) * 0.35; }
          if (ctx.time >= m.press) { m.press = ctx.time + (key === 'hop' ? ctx.rng.range(0.7, 3) : ctx.rng.range(0.4, 1.1)); pad.tapA(); }
          return;
        }
        if (state.phase !== 'pick') return;
        if (m.want || ctx.time < m.at) return;
        if (c.at !== 'in') {
          // From the sofa: whoever keeps count knows which kind of room is more likely, the others guess.
          const teeth = deck.filter((x) => x.k === 'monster').length / Math.max(1, deck.length);
          m.want = (ctx.rng.chance(ctx.skill(pid)) ? teeth > 0.5 : ctx.rng.chance(0.5)) ? 'monster' : 'loot'; pad.act({ k: 'choice', v: [m.want] }); return;
        }
        // Weigh the sack against the next room, with a gambler's sense of odds: clear for good bots, foggy for others.
        const skill = ctx.skill(pid), crew = inside().length, seen = clamp(risk() * (1 + ctx.rng.gauss() * (1.1 - skill) * 0.5), 0.02, 0.95);
        const top = Math.max(...state.crew.map((x) => x.bank)), behind = state.run === RUNS - 1 ? clamp((top - c.bank) / 40, 0, 0.5) : 0;
        const stake = c.sack + floor() / 1.6, company = Math.max(1, crew * 0.7), gain = (((n + 4) / 2) * 3.2 * worth()) / company;
        const stay = (1 - seen) * (stake + gain * 0.95) * (1 + m.bold + behind + ctx.rng.range(-0.12, 0.12));
        const leaveNow = stake + (crownHere() ? CROWN * worth() * (crew <= 2 ? 0.7 : 0.3) : 0);
        m.want = stay > leaveNow ? 'go' : 'home';
        pad.act({ k: 'choice', v: [m.want] });
      },
      timeout: () => ({ scores: Object.fromEntries(state.crew.map((c) => [c.id, c.bank])) }),
    };
  },
});
