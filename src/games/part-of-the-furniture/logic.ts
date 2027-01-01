import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp, damp, stick } from '@/shared/math';
import { BASE, BOW, colsFor, DELIVER, FIRST_BOW, FLOORS, KINDS, LENS, MOVING, NAMES, NIGHTS, placeOf, ROOM_W, ROOM_X, SLIDE, THUMP, TORCH, type Kind, type Piece, type State } from './room';

/** Seconds of light per night, and how long people may take to hide. The dark ends as soon as everybody has settled. */
const LIGHT = [9, 9, 8.5, 8, 10], DARK = [11, 9, 8.5, 8, 8], DARK_MIN = 2.6;
const STAMPS = 3, LAST_STAMPS = 4, PENALTY = 1.5, RELOAD = 0.45;
/** Lungs: seconds to empty them, seconds to fill them, and how long a gasp takes. */
const HOLD = 3.1, REFILL = 2.6, GASP = 1.25;
const LENS_SPEED = 1180, HAUNT_CD = 2.4, OFFER = 6;
/**
 * By size of the crew, 3 to 7: how many finds the inspector needs, how much real furniture stands there on the first night, and how much more is
 * delivered before each later one. There always stay a few free places more than there are people who need one.
 */
const FAIR: Record<number, { need: number; real: number; more: number[] }> = {
  3: { need: 9, real: 10, more: [2, 2, 1, 1] }, 4: { need: 10, real: 9, more: [2, 2, 1, 0] }, 5: { need: 12, real: 10, more: [2, 1, 1, 1] }, 6: { need: 12, real: 9, more: [2, 1, 1, 1] }, 7: { need: 13, real: 9, more: [1, 1, 1, 1] },
};

interface Hider {
  kind: number; place: number; last: number;
  offers: Kind[]; places: number[];
  air: number; gasp: number; knocked: boolean; cd: number; fooled: number; held: number;
  /** computer players only */
  wait: number; nerve: number; whim: number;
}

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, soloId = ctx.solo!, crewIds = ctx.teams[1]!, size = crewIds.length, fair = FAIR[clamp(size, 3, 7)]!, cols = colsFor(size), PLACES = cols * 3;
    const slot = new Map(ctx.players.map((p, i) => [p.id, i]));
    const real: Piece[] = [];
    const taken = (i: number) => real.some((p) => p.i === i);
    const free = () => Array.from({ length: PLACES }, (_, i) => i).filter((i) => !taken(i));
    /** Real furniture: spread over the floors, never the same thing side by side. */
    function deliver(): Piece {
      const perFloor = [0, 0, 0]; for (const p of real) perFloor[Math.floor(p.i / cols)]!++;
      const low = Math.min(...perFloor), spots = free().filter((i) => perFloor[Math.floor(i / cols)]! <= low + 1), i = rng.pick(spots.length ? spots : free());
      const near = real.filter((p) => Math.abs(p.i - i) === 1).map((p) => p.k), count = KINDS.map((_, k) => real.filter((p) => p.k === k).length), kinds = KINDS.map((_, k) => k).filter((k) => !near.includes(k)), rare = Math.min(...kinds.map((k) => count[k]!));
      const piece: Piece = { i, k: rng.pick(kinds.filter((k) => count[k]! <= rare + 1)), c: slot.get(rng.pick(crewIds))!, b: 0 };
      real.push(piece);
      return piece;
    }
    for (let i = 0; i < fair.real; i++) deliver();
    const inOrder = (list: Piece[]) => [...list].sort((a, b) => a.i - b.i);

    const state: State = {
      now: { st: 'bow', at: 0, sec: FIRST_BOW, night: 1, torch: false, worth: 1, slide: -9 }, floor: inOrder(real), bows: [], aim: { x: ROOM_X + ROOM_W / 2, y: BASE[1] - 110 }, on: -1, stamps: STAMPS,
      crew: crewIds.map((id) => ({ id, out: false, nights: 0 })), found: 0, need: fair.need, hidden: 0,
    };
    const { now, aim } = state;
    const crewOf = (id: Pid) => state.crew.find((c) => c.id === id)!;
    const hiders = new Map<Pid, Hider>(crewIds.map((id) => [id, { kind: -1, place: -1, last: -1, offers: [], places: [], air: 1, gasp: 0, knocked: false, cd: 0, fooled: 0, held: 0, wait: rng.range(0.8, 2.4), nerve: 0, whim: rng.next() }]));
    // Everybody shows up among the furniture before the first night, where there is room.
    { const spots = rng.shuffle(free().filter((i) => i >= cols)).concat(rng.shuffle(free().filter((i) => i < cols))); state.bows = crewIds.map((id, i) => ({ id, i: spots[i]! })); }

    let ends = FIRST_BOW, vx = 0, vy = 0, reload = 0, misses = 0, hits = 0, pending = -1, closing = false, lastKnock: { by: Pid; i: number; at: number } | null = null;

    /* ------------------------------------------------------------ phones */

    const secs = (sec: number) => sec * ctx.patience;
    function soloPad() {
      const light = now.st === 'light', left = state.stamps;
      ctx.control(soloId, { kind: 'pad', stick: true, note: light ? (now.torch ? `Torch only. ${times()}` : 'Who was not there before?') : now.st === 'bow' ? 'Remember the room' : 'They are hiding', buttons: [{ id: 'a', label: 'STAMP', ...(light && left > 0 ? null : { disabled: true }) }] });
    }
    function askKind(id: Pid) {
      const h = hiders.get(id)!;
      ctx.control(id, { kind: 'choice', key: `k${now.night}`, prompt: 'What are you tonight?', layout: 'list', options: h.offers.map((k) => ({ id: k, label: NAMES[k][0], sub: NAMES[k][1] })) });
    }
    const gone = (i: number) => taken(i) || [...hiders.values()].some((h) => h.place === i);
    function askPlace(id: Pid) {
      const h = hiders.get(id)!;
      if (!h.places.some((i) => !gone(i))) h.places = rng.sample(free().filter((i) => !gone(i)), OFFER).sort((a, b) => a - b);
      ctx.control(id, { kind: 'choice', key: `p${now.night}`, prompt: `Where does the ${NAMES[KINDS[h.kind]!][0]} go?`, layout: 'grid', options: h.places.map((i) => ({ id: String(i), label: `No. ${i + 1}`, sub: gone(i) ? 'Taken' : FLOORS[Math.floor(i / cols)]!, ...(gone(i) ? { disabled: true } : null) })) });
    }
    const you = (h: Hider) => `${NAMES[KINDS[h.kind]!][0]}, number ${h.place + 1}`;
    function hidden(id: Pid) { const h = hiders.get(id)!; ctx.control(id, { kind: 'info', tone: 'secret', title: you(h), body: 'Find your number on the TV. When the light comes on, hold STILL.' }); }
    /** Lungs in four steps: enough to feel them, few enough messages. */
    function crewPad(id: Pid) {
      const h = hiders.get(id)!, c = crewOf(id);
      if (c.out) { ctx.control(id, HAUNT[h.cd > 0 ? 1 : 0]!); return; }
      ctx.control(id, { kind: 'pad', title: you(h), buttons: [{ id: 'a', label: 'STILL', press: 'hold', cooldown: Math.ceil((1 - h.air) * 4) / 4, ...(h.gasp > 0 ? { disabled: true } : null) }, { id: 'b', label: 'KNOCK', ...(h.knocked ? { disabled: true } : null) }] });
    }
    const HAUNT: ControllerSpec[] = [false, true].map((disabled) => ({ kind: 'pad', note: 'Found! Now rattle the others.', buttons: [{ id: 'b', label: 'KNOCK', disabled }] }));

    const hud = () => ctx.hud({ label: `Night ${now.night} of ${NIGHTS}`, scores: { [soloId]: state.found, ...Object.fromEntries(state.crew.map((c) => [c.id, c.nights])) }, out: state.crew.filter((c) => c.out).map((c) => c.id) });

    /* ------------------------------------------------------------ a night */

    function stage(st: State['now']['st'], sec: number) { Object.assign(now, { st, at: ctx.time, sec, torch: st === 'light' && now.night === NIGHTS }); ends = ctx.time + sec; closing = false; }
    /** What a find counts on the last night: twice, or as much as it takes for a perfect night to turn everything round. */
    const lastWorth = () => Math.max(2, Math.ceil((state.need - state.found) / Math.min(LAST_STAMPS, size)));
    const times = () => (now.worth === 2 ? 'Finds count twice.' : `Finds count ${['', '', '', 'three', 'four'][now.worth] ?? 'five'} times.`);

    function prepare() {
      for (const id of crewIds) {
        const h = hiders.get(id)!;
        Object.assign(h, { last: h.place, kind: -1, place: -1, air: 1, gasp: 0, knocked: false, cd: 0, wait: rng.range(1.6, 3.6) - ctx.skill(id) * 0.6, offers: rng.sample(KINDS, 3) });
        h.places = rng.sample(free().filter((i) => i !== h.last), OFFER).sort((a, b) => a - b);
        crewOf(id).out = false;
        askKind(id);
      }
      state.hidden = 0;
    }
    function goDark() {
      stage('dark', secs(DARK[now.night - 1]!));
      if (now.night === NIGHTS) now.worth = lastWorth();
      state.bows = []; soloPad(); hud();
      ctx.sfx('powerdown', { vol: 0.5 }); ctx.sfx('whisper', { vol: 0.5 }); ctx.emit('dark');
      if (now.night === NIGHTS) { ctx.banner('POWER CUT', { sub: `Torch only. ${times()}`, color: '#ffb35c', sec: 2.2 }); ctx.sfx('sting_suspense', { vol: 0.7 }); }
    }
    function settle(id: Pid, i: number) {
      const h = hiders.get(id)!;
      h.place = i; state.hidden++;
      ctx.sfx('place', { vol: 0.3, rate: rng.range(0.8, 1.2) });
      hidden(id);
      for (const o of crewIds) { const q = hiders.get(o)!; if (o !== id && q.kind >= 0 && q.place < 0 && q.places.includes(i)) askPlace(o); }
    }
    /** Time is up: whoever has not chosen stumbles into the next best place. */
    function shove() {
      for (const id of crewIds) {
        const h = hiders.get(id)!;
        if (h.kind < 0) h.kind = KINDS.indexOf(rng.pick(h.offers));
        if (h.place < 0) { const open = free().filter((i) => !gone(i) && i !== h.last); settle(id, rng.pick(open.length ? open : free().filter((i) => !gone(i)))); }
      }
    }
    function goLight() {
      shove();
      state.floor = inOrder([...real, ...crewIds.map((id): Piece => { const h = hiders.get(id)!; return { i: h.place, k: h.kind, c: slot.get(id)!, b: 1 }; })]);
      for (const p of real) delete p.m;
      state.stamps = now.night === NIGHTS ? LAST_STAMPS : STAMPS;
      stage('light', LIGHT[now.night - 1]!);
      for (const id of crewIds) { hiders.get(id)!.nerve = 0; crewPad(id); }
      soloPad(); hud(); think0();
      ctx.sfx('tv_on', { vol: 0.8 }); ctx.sfx('ding', { vol: 0.6 }); ctx.emit('light'); ctx.buzz(crewIds, 'tick'); ctx.buzz(soloId, 'hit');
    }
    /** The light has been on long enough: whoever was not found steps out and takes a bow. */
    function goBow() {
      const safe = state.crew.filter((c) => !c.out);
      for (const c of safe) { c.nights++; ctx.buzz(c.id, 'win'); }
      const bows = safe.map((c) => ({ id: c.id, i: hiders.get(c.id)!.place }));
      // Copies: what moves or arrives next must not show before its time.
      const before = real.map((p) => ({ ...p }));
      state.floor = inOrder(before); state.bows = bows; state.on = -1;
      if (bows.length) { ctx.sfx('laugh', { vol: 0.8 }); ctx.sfx('pop'); }
      if (now.night >= NIGHTS) { hud(); end(1); return; }
      now.night++;
      const moving = now.night === MOVING, wait = moving ? SLIDE + 1 : 0;
      stage('bow', BOW + wait); hud(); ctx.emit('bow', { n: bows.length }); ctx.sfx('bell', { vol: 0.7 });
      // What moves and what is delivered later is known now, so that nobody is offered a place that is about to be taken.
      if (moving) for (const p of real) p.i = Math.floor(p.i / cols) * cols + ((p.i + 1) % cols);
      const moved = inOrder(real.map((p) => ({ ...p }))), fresh = Array.from({ length: fair.more[now.night - 2]! }, deliver);
      prepare(); soloPad();
      if (moving) ctx.after(DELIVER - 0.45, () => ctx.banner('MOVING DAY', { sub: 'Everything goes one place to the right.', color: '#ffb35c', sec: 1.35 }));
      if (moving) ctx.after(DELIVER + 0.75, () => { state.floor = moved; now.slide = ctx.time; ctx.sfx('whoosh_big', { vol: 0.5 }); ctx.sfx('slide', { vol: 0.7 }); });
      ctx.after(DELIVER + wait, () => { state.floor = inOrder(real); ctx.emit('deliver', { list: fresh.map((p) => p.i) }); if (fresh.length) { ctx.sfx('thud', { vol: 0.8 }); ctx.sfx('wood', { vol: 0.6 }); } });
    }

    /* ------------------------------------------------------------ under the lens */

    const owner = (i: number) => crewIds.find((id) => hiders.get(id)!.place === i && !crewOf(id).out);
    const at = (i: number) => { const p = placeOf(cols, i); return { x: p.x, y: p.y - 105 }; };
    function press() {
      if (pending >= 0 || reload > 0 || closing) return;
      const piece = state.floor.find((p) => p.i === state.on);
      if (!piece || piece.m) { ctx.sfx('ui_error', { vol: 0.4 }); return; }
      pending = piece.i; reload = RELOAD + THUMP; state.stamps--;
      ctx.emit('stamp', { i: piece.i }); ctx.sfx('swing', { vol: 0.5 });
      ctx.after(THUMP, () => { const i = pending; pending = -1; if (!ctx.finished) verdict(i); });
    }
    function verdict(i: number) {
      const piece = state.floor.find((p) => p.i === i), id = owner(i);
      if (!piece) return;
      ctx.sfx('stamp');
      if (id) {
        const worth = now.worth;
        hits++; state.found += worth; crewOf(id).out = true; state.floor = state.floor.filter((p) => p !== piece);
        ctx.emit('caught', { i, id, k: piece.k, worth }); ctx.sfx('spring'); ctx.sfx('cheer', { vol: 0.6 }); ctx.buzz(id, 'lose'); ctx.buzz(soloId, 'win');
        hiders.get(id)!.cd = 1; crewPad(id);
        if (state.found >= state.need) { closing = true; hud(); ctx.after(1.1, () => end(0)); return; }
      } else {
        misses++; piece.m = 1; state.floor = [...state.floor]; ends -= PENALTY; now.sec -= PENALTY;
        ctx.emit('oops', { i }); ctx.sfx('wrong', { vol: 0.7 }); ctx.buzz(soloId, 'lose');
        if (lastKnock && lastKnock.i === i && ctx.time - lastKnock.at < 3) hiders.get(lastKnock.by)!.fooled++;
      }
      hud();
      if (ends - ctx.time < 0.9) close(0.9);
      if (!state.stamps || !state.crew.some((c) => !c.out)) close(state.stamps ? 1.1 : 0.9);
      if (!state.stamps) soloPad();
    }
    function close(sec: number) { if (closing) return; closing = true; ends = ctx.time + sec; }

    function rattle(i: number, by: Pid, shown: boolean) {
      if (i < 0) return;
      lastKnock = { by, i, at: ctx.time };
      // Who did it only shows once they have been found anyway.
      ctx.emit('knock', { i, by: shown ? by : null }); ctx.sfx('wood', { vol: 0.7, rate: rng.range(0.9, 1.3) });
    }
    /** The piece next door, whoever it is. */
    function neighbour(i: number) { const a = at(i); let best = -1, d = Infinity; for (const p of state.floor) { if (p.i === i) continue; const b = at(p.i), q = Math.hypot(a.x - b.x, (a.y - b.y) * 1.4); if (q < d) { d = q; best = p.i; } } return best; }

    function end(winner: 0 | 1) {
      if (ctx.finished) return;
      const scores: Record<Pid, number> = { [soloId]: state.found * 10 - misses }, display: Record<Pid, string> = { [soloId]: `${Math.min(state.found, state.need)} of ${state.need} found` }, stats: Record<Pid, Record<string, number>> = { [soloId]: { hits, falls: misses } };
      for (const c of state.crew) { const h = hiders.get(c.id)!; scores[c.id] = c.nights * 100 + h.fooled * 10 + Math.min(9, h.held * 0.3); display[c.id] = `${c.nights} ${c.nights === 1 ? 'night' : 'nights'}`; stats[c.id] = { falls: now.night - c.nights, hits: h.fooled }; }
      Object.assign(now, { torch: false, st: 'bow', at: ctx.time, sec: 9 });
      state.on = -1; hud(); ctx.hud({ timer: null });
      ctx.sfx('cheer_big'); ctx.sfx(winner ? 'fanfare_big' : 'gong');
      ctx.finish({ scores, winner, display, stats }, { outro: 5, banner: winner ? 'SOLD AS SEEN' : 'ALL ACCOUNTED FOR' });
    }

    prepare(); soloPad(); hud();

    /* ------------------------------------------------------------ the inspector as a computer: what he believes about every place */

    const doubt = new Map<number, number>();
    let target = -1, dwell = 0, pause = 0;
    function think0() {
      const s = ctx.skill(soloId), sharp = clamp(0.24 + s * 0.52 - (size - 3) * 0.03, 0.2, 0.8) * (now.torch ? 0.8 : now.night === MOVING ? 0.9 : 1);
      doubt.clear(); target = -1; pause = rng.range(0.8, 1.3) - s * 0.3;
      for (const p of state.floor) doubt.set(p.i, owner(p.i) ? (rng.chance(sharp) ? rng.range(0.55, 0.95) : rng.range(0.1, 0.4)) : rng.chance(0.2 - s * 0.14) ? rng.range(0.4, 0.8) : rng.range(0, 0.25));
    }
    const seen = (i: number) => !now.torch || Math.hypot(at(i).x - aim.x, at(i).y - aim.y) < TORCH;

    return {
      state,
      tick(dt) {
        if (ctx.finished) return;
        const left = ends - ctx.time;
        reload = Math.max(0, reload - dt);

        // The lens may wander at any time, but it only means something in the light.
        const s = stick(ctx.pad(soloId));
        vx = damp(vx, s.x * LENS_SPEED, 13, dt); vy = damp(vy, s.y * LENS_SPEED, 13, dt);
        aim.x = clamp(aim.x + vx * dt, ROOM_X + 50, ROOM_X + ROOM_W - 40); aim.y = clamp(aim.y + vy * dt, 170, BASE[2] - 40);
        let on = -1;
        if (now.st === 'light') {
          let d = LENS * 1.25;
          for (const p of state.floor) { const a = at(p.i), q = Math.hypot(a.x - aim.x, a.y - aim.y); if (q < d) { d = q; on = p.i; } }
          // Let go of the stick and it settles over what it is looking at.
          if (on >= 0 && s.m === 0 && Math.abs(vx) + Math.abs(vy) < 240) { const a = at(on); aim.x = damp(aim.x, a.x, 7, dt); aim.y = damp(aim.y, a.y, 7, dt); }
          if (ctx.pad(soloId).aDown) press();
        }
        state.on = on;

        if (now.st === 'light') {
          let changed = false;
          for (const id of crewIds) {
            const h = hiders.get(id)!, pad = ctx.pad(id);
            if (crewOf(id).out) {
              if (h.cd > 0 && (h.cd -= dt) <= 0) crewPad(id);
              if (pad.bDown && h.cd <= 0) { h.cd = HAUNT_CD; crewPad(id); const near = real.filter((p) => !p.m && Math.hypot(at(p.i).x - aim.x, at(p.i).y - aim.y) < 640); rattle(rng.pick(near.length ? near : real).i, id, true); }
              continue;
            }
            const still = pad.a && h.gasp <= 0 && h.air > 0;
            if (h.gasp > 0) h.gasp -= dt;
            else if (still) { h.air -= dt / HOLD; h.held += dt; if (h.air <= 0) { h.air = 0; h.gasp = GASP; ctx.emit('gasp', { i: h.place }); ctx.sfx('gasp', { vol: 0.7 }); ctx.buzz(id, 'hit'); } }
            if (!still) h.air = Math.min(1, h.air + dt / REFILL);
            if (pad.bDown && !h.knocked) { h.knocked = true; rattle(neighbour(h.place), id, false); }
            const piece = state.floor.find((p) => p.i === h.place)!, b = h.gasp > 0 ? 2 : still ? 0 : 1;
            if (piece.b !== b) { piece.b = b; changed = true; }
            crewPad(id);
          }
          if (changed) state.floor = [...state.floor];
          // A stamp on its way down still counts, and what it found gets a moment of its own.
          if (left <= 0 && pending < 0) goBow();
        } else if (now.st === 'dark') {
          const settled = state.hidden === size;
          if (settled && ctx.time - now.at > DARK_MIN && left > 0.7) ends = ctx.time + 0.6;
          if (left <= 0) goLight();
        } else if (left <= 0) goDark();
        ctx.hud({ timer: now.st === 'bow' ? null : Math.max(0, Math.ceil(ends - ctx.time)) });
      },

      onAction(id, action) {
        const h = hiders.get(id);
        if (!h || action.k !== 'choice' || now.st === 'light' || ctx.finished) return;
        const v = action.v[0]!;
        if (h.kind < 0) { if (h.offers.includes(v as Kind)) { h.kind = KINDS.indexOf(v as Kind); h.wait = rng.range(1.4, 3.8); askPlace(id); } } else if (h.place < 0) { const i = Number(v); if (h.places.includes(i) && !gone(i)) settle(id, i); else askPlace(id); }
      },

      bot(id, pad, dt) {
        pad.a = false; pad.x = pad.y = 0;
        if (id === soloId) { inspect(pad, dt); return; }
        const h = hiders.get(id)!, skill = ctx.skill(id), c = crewOf(id);
        if (now.st !== 'light') {
          if (h.place >= 0 || (h.wait -= dt) > 0) return;
          if (h.kind < 0) pad.act({ k: 'choice', v: [rng.pick(h.offers)] });
          else { const open = h.places.filter((i) => !gone(i)); if (open.length) pad.act({ k: 'choice', v: [String(rng.pick(open))] }); h.wait = 0.5; }
          return;
        }
        if (c.out) { if (h.cd <= 0 && rng.chance(dt * 0.6)) pad.tapB(); return; }
        const a = at(h.place), d = Math.hypot(a.x - aim.x, a.y - aim.y), scared = d < 210 + skill * 160;
        // Nerves: it takes a moment to notice the lens, and some hold on until it is too late.
        h.nerve = clamp(h.nerve + (scared ? dt : -dt * 2), 0, 1);
        if (h.nerve > 0.32 - skill * 0.22 && (h.air > 0.12 || skill < 0.5) && h.gasp <= 0) pad.a = true;
        if (!h.knocked && d < 340 && d > 90 && rng.chance(dt * (0.12 + h.whim * 0.5))) pad.tapB();
      },
      timeout: () => ({ scores: Object.fromEntries([[soloId, state.found], ...state.crew.map((c) => [c.id, c.nights] as const)]), winner: state.found >= state.need ? 0 : 1 }),
    };

    function inspect(pad: { x: number; y: number; tapA(): void }, dt: number) {
      const s = ctx.skill(soloId);
      if (now.st !== 'light') { const t = ctx.time * 0.5; pad.x = Math.sin(t * 1.7) * 0.3; pad.y = Math.cos(t * 1.3) * 0.22; return; }
      if ((pause -= dt) > 0) return;
      for (const p of state.floor) {
        // A gasp is hard to miss, breathing only shows close by.
        if (p.b === 2 && seen(p.i)) doubt.set(p.i, doubt.get(p.i)! + dt * (0.5 + s)); else if (p.b === 1 && p.i === state.on) doubt.set(p.i, doubt.get(p.i)! + dt * (0.25 + s * 0.75));
      }
      if (lastKnock && ctx.time - lastKnock.at < dt * 1.5 && seen(lastKnock.i) && rng.chance(0.5)) doubt.set(lastKnock.i, (doubt.get(lastKnock.i) ?? 0) + 0.45 - s * 0.25);
      const here = state.floor.find((p) => p.i === target);
      if (!here || here.m) {
        let best = -1;
        target = -1;
        for (const p of state.floor) { if (p.m) continue; const a = at(p.i), far = Math.hypot(a.x - aim.x, a.y - aim.y), v = (seen(p.i) ? doubt.get(p.i)! : doubt.get(p.i)! * 0.5 + 0.12) - far * 0.00035 + rng.range(0, 0.1); if (target < 0 || v > best) { best = v; target = p.i; } }
        dwell = 0;
        if (target < 0) return;
      }
      const a = at(target), dx = a.x - aim.x, dy = a.y - aim.y, d = Math.hypot(dx, dy);
      if (d > 34) { const k = Math.min(1, d / 260 + 0.15); pad.x = (dx / d) * k; pad.y = (dy / d) * k; }
      if (d > 80) return;
      dwell += dt;
      const v = doubt.get(target)!, panic = ends - ctx.time < 1.6 ? 0.25 : 0;
      if (state.on === target && dwell > 0.62 - s * 0.3 && v > 0.62 - panic) { pad.tapA(); doubt.set(target, 0); dwell = 0; target = -1; pause = rng.range(0.35, 0.8) - s * 0.2; } else if (dwell > 0.9 + rng.range(0, 0.4)) { doubt.set(target, v * 0.45); target = -1; }
    }
  },
});
