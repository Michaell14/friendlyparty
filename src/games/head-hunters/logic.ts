import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp, pushCircleFromBox, stick } from '@/shared/math';
import { CAST, KINDS, LIPS, makeCrowd, middle, place, POSTER, posterW, REACH, type KindId, type Spot, type Suspect } from './crowd';

const SPEED = 1300, STUN = 1.5, POSTER_SEC = 1.6, LIMIT = 12, AFTER_FIRST = 3, REVEAL = 1.55;
const PAY = [5, 3, 2, 1];
/** A cloud hides a corner for a while, but never until the time is up: whoever knows where to look still gets there. */
export const JAM_R = 200, JAM_SEC = 1.7;
const JAM_CD = 2.3;

export interface Lens { id: Pid; x: number; y: number; /** seek = searching, stun = caught the wrong one, found = done, may jam */ st: 'seek' | 'stun' | 'found'; /** bit per wanted one caught */ got: number; /** 0 = first; -1 = not yet */ place: number; rdy: boolean; /** last in the ranking, so their phone knows roughly where to look */ tip: boolean }
export interface State {
  lenses: Lens[];
  round: { no: number; of: number; kind: KindId; seed: number; wanted: string[]; phase: 'poster' | 'seek' | 'reveal'; /** game time at which the crowd starts moving */ t0: number };
  /** Clouds of static: x, y, slot, game time at which they are gone. */
  jams: { id: number; x: number; y: number; s: number; end: number }[];
}
interface Mind { vx: number; vy: number; stun: number; cd: number; pts: number; found: number; wrong: number; quick: number; findAt: number; think: number; tx: number; ty: number; press: number; nerve: number; note?: string }

const LOOK: ControllerSpec = { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'CATCH' }] };
const WAIT: ControllerSpec = { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'CATCH', disabled: true }] };
/** From this channel on, whoever is last gets a tip. */
const TIP_FROM = 2;
const JAM: ControllerSpec = { kind: 'pad', stick: true, note: 'Found! Now jam the others', buttons: [{ id: 'a', label: 'JAM' }] };
const JAM_WAIT: ControllerSpec = { kind: 'pad', stick: true, note: 'Found! Now jam the others', buttons: [{ id: 'a', label: 'JAM', disabled: true }] };

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, n = ctx.players.length;
    const kinds: KindId[] = ['audience', ...rng.shuffle<KindId>(['street', 'dark', 'lineup', 'tiny', 'pair']), 'rush'];
    // The players themselves are the most wanted, then the rest of the cast.
    const mine = rng.shuffle(ctx.players.map((p) => p.char)), rest = rng.shuffle(CAST.filter((c) => !mine.includes(c))), queue = [...mine, ...rest];
    const state: State = {
      lenses: ctx.ids.map((id, i) => ({ id, x: 960 + ((i + 0.5) / n - 0.5) * 1500, y: 940, st: 'seek', got: 0, place: -1, rdy: true, tip: false })),
      round: next(0), jams: [],
    };
    const minds = new Map<Pid, Mind>(ctx.ids.map((id) => [id, { vx: 0, vy: 0, stun: 0, cd: 0, pts: 0, found: 0, wrong: 0, quick: 0, findAt: 0, think: 0, tx: 960, ty: 560, press: 0, nerve: rng.next() }]));
    let crowd: Suspect[] = [], since = 0, firstAt = -1, order = 0, jamId = 0;
    const spot: Spot = { x: 0, y: 0, face: 1 };
    load();

    function next(no: number): State['round'] {
      const kind = kinds[no]!, faces = Object.keys(LIPS), wanted: string[] = [];
      while (wanted.length < (kind === 'pair' ? 2 : 1)) {
        const at = kind === 'lineup' ? Math.max(0, queue.findIndex((c) => faces.includes(c))) : 0, c = queue.splice(at, 1)[0]!;
        wanted.push(c); queue.push(c);
      }
      return { no, of: kinds.length, kind, seed: rng.int(1, 1e6), wanted, phase: 'poster', t0: 0 };
    }
    function load() { crowd = makeCrowd(state.round.kind, state.round.seed, state.round.wanted); }
    const hud = () => ctx.hud({ label: `Channel ${state.round.no + 1}/${kinds.length}`, scores: Object.fromEntries(ctx.ids.map((id) => [id, minds.get(id)!.pts])) });

    const pad = (id: Pid, on: boolean) => { const { note } = minds.get(id)!; ctx.control(id, note ? { ...(on ? LOOK : WAIT), note } : on ? LOOK : WAIT); };

    /** Whoever is behind hears roughly where to look. Everybody can see that they know, so it pays to stay close to them. */
    function tipOff(no: number) {
      for (const l of state.lenses) { l.tip = false; delete minds.get(l.id)!.note; }
      const order = ctx.ids.map((id) => minds.get(id)!.pts).sort((a, b) => a - b), low = order[0]!;
      if (no < TIP_FROM || low === order.at(-1)) return;
      const last = rng.shuffle(state.lenses.filter((l) => minds.get(l.id)!.pts === low)).slice(0, n > 6 ? 2 : 1), s = crowd[0]!, m = KINDS[state.round.kind].motion;
      const text = m === 'lanes' || m === 'rush' ? (s.y < 520 ? 'top rows' : s.y > 790 ? 'bottom rows' : 'middle rows') : s.x < 700 ? 'left side' : s.x > 1220 ? 'right side' : 'in the middle';
      for (const l of last) { l.tip = true; minds.get(l.id)!.note = `Tip: ${text}`; ctx.buzz(l.id, 'win'); }
    }

    function begin(no: number) {
      state.round = no ? next(no) : state.round;
      if (no) load();
      state.jams = []; since = 0; firstAt = -1; order = 0;
      for (const l of state.lenses) { l.st = 'seek'; l.got = 0; l.place = -1; l.rdy = true; Object.assign(minds.get(l.id)!, { stun: 0, cd: 0, press: 0, think: 0 }); }
      tipOff(no);
      for (const id of ctx.ids) pad(id, false);
      ctx.sfx('channel_flip'); ctx.after(0.25, () => ctx.sfx('stamp', { vol: 0.8 }));
      if (no === kinds.length - 1) ctx.after(0.5, () => ctx.sfx('sting_suspense', { vol: 0.7 }));
      hud(); ctx.hud({ timer: null });
    }
    function open() {
      state.round = { ...state.round, phase: 'seek', t0: ctx.time }; since = 0;
      for (const id of ctx.ids) pad(id, true);
      ctx.sfx('whoosh');
      const hard: Record<KindId, number> = { audience: 2.9, street: 3.1, dark: 4.4, lineup: 4, tiny: 4.2, pair: 2.6, rush: 3.2 };
      for (const id of ctx.ids) { const m = minds.get(id)!; m.findAt = Math.max(1.1, hard[state.round.kind] * (1.5 - 0.75 * ctx.skill(id)) * rng.range(0.55, 1.45) * (m.note ? 0.55 : 1)); m.think = 0; }
    }

    function found(l: Lens, m: Mind, which: number) {
      const all = (1 << state.round.wanted.length) - 1;
      l.got |= 1 << which;
      ctx.buzz(l.id, 'tick');
      if (l.got !== all) { ctx.sfx('correct', { vol: 0.5 }); ctx.emit('half', { id: l.id, i: which }); m.findAt = since + rng.range(0.8, 2.4) * (1.6 - ctx.skill(l.id)); return; }
      const v = (PAY[order] ?? 1) * (state.round.no === kinds.length - 1 ? 2 : 1);
      l.place = order++; l.st = 'found'; l.rdy = false; m.cd = 0.7;
      m.pts += v; m.found++; m.quick += Math.max(0, 1 - since / 20);
      if (firstAt < 0) { firstAt = since; ctx.sfx('camera'); ctx.sfx('cheer', { vol: 0.7 }); } else ctx.sfx('correct', { vol: 0.7 });
      ctx.buzz(l.id, 'win'); ctx.control(l.id, JAM_WAIT);
      ctx.emit('found', { id: l.id, v, place: l.place });
      hud();
    }

    function press(l: Lens, m: Mind, at: number) {
      // Judged at what the player saw: the moment of the press, a touch earlier for the way to the screen, or now.
      const t = ctx.time - state.round.t0, seen = clamp(at - state.round.t0 - 0.08, t - 0.35, t);
      let best = Infinity, who = -1;
      for (let i = 0; i < crowd.length; i++) {
        const s = crowd[i]!, wanted = i < state.round.wanted.length;
        let d = Infinity;
        for (const u of wanted ? [seen, t] : [seen]) { place(state.round.kind, s, u, spot); d = Math.min(d, Math.hypot(spot.x - l.x, spot.y - middle(s) - l.y)); }
        if (wanted && d < REACH && !(l.got & (1 << i))) { found(l, m, i); return; }
        if (d < best) { best = d; who = i; }
      }
      if (best > REACH) { ctx.sfx('camera', { vol: 0.25, rate: 1.4 }); ctx.emit('miss', { id: l.id }); return; }
      if (who < state.round.wanted.length) return; // half of a pair twice: no harm done
      m.stun = STUN; m.wrong++; l.st = 'stun';
      pad(l.id, false);
      ctx.sfx('static_burst', { vol: 0.5 }); ctx.sfx('wrong', { vol: 0.45 }); ctx.buzz(l.id, 'lose');
      ctx.emit('wrong', { id: l.id, i: who, say: rng.int(0, 99) });
    }

    function jam(l: Lens, m: Mind) {
      m.cd = JAM_CD; l.rdy = false; ctx.control(l.id, JAM_WAIT);
      state.jams = [...state.jams, { id: ++jamId, x: Math.round(l.x), y: Math.round(l.y), s: ctx.player(l.id).slot, end: ctx.time + JAM_SEC }];
      ctx.sfx('static_burst', { vol: 0.45, rate: 1.2 });
      for (const o of state.lenses) if (o.st !== 'found' && Math.hypot(o.x - l.x, o.y - l.y) < JAM_R) ctx.buzz(o.id, 'hit');
    }

    function reveal() {
      state.round = { ...state.round, phase: 'reveal' }; since = 0;
      state.jams = [];
      ctx.control('all', WAIT); ctx.hud({ timer: null });
      if (order) ctx.sfx('sting_reveal', { vol: 0.7 }); else { ctx.sfx('sting_bad', { vol: 0.7 }); ctx.sfx('laugh', { vol: 0.6 }); }
      ctx.emit('reveal', { t: Math.round((ctx.time - state.round.t0) * 1000) / 1000 });
    }

    function end() {
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const id of ctx.ids) {
        const m = minds.get(id)!;
        scores[id] = m.pts + m.quick / 100; display[id] = `${m.pts} points`; stats[id] = { correct: m.found, falls: m.wrong };
      }
      ctx.sfx('fanfare_big');
      ctx.finish({ scores, display, stats, unit: 'points' }, { outro: 4, banner: '' });
    }

    begin(0);

    return {
      state,
      tick(dt) {
        if (ctx.finished) return;
        since += dt;
        const { round } = state;
        for (const l of state.lenses) {
          const m = minds.get(l.id)!, s = stick(ctx.pad(l.id)), p = ctx.pad(l.id);
          let v = SPEED * s.m ** 0.7; // gentle near the middle for fine aiming, quick at the rim
          if (l.st === 'stun') { v *= 0.25; if ((m.stun -= dt) <= 0) { l.st = 'seek'; if (round.phase === 'seek') pad(l.id, true); } }
          if (l.st !== 'found') for (const j of state.jams) if (Math.hypot(j.x - l.x, j.y - l.y) < JAM_R) { v *= 0.4; break; }
          const k = 1 - Math.exp(-16 * dt);
          m.vx += (s.x * v - m.vx) * k; m.vy += (s.y * v - m.vy) * k;
          l.x = clamp(l.x + m.vx * dt, 40, 1880); l.y = clamp(l.y + m.vy * dt, 150, 1040);
          // Nobody covers the poster: the lens slides along its edge. The box reaches past the corner, so the way out is always up or right.
          if (round.phase !== 'reveal') pushCircleFromBox(l, 52, { x: -900, y: POSTER.y, w: 900 + POSTER.x + posterW(round.kind), h: 1200 });
          if (round.phase !== 'seek') continue;
          if (l.st === 'found') {
            if (!l.rdy && (m.cd -= dt) <= 0) { l.rdy = true; ctx.control(l.id, JAM); }
            if (p.aDown && l.rdy) jam(l, m);
          } else if (l.st === 'seek' && p.aDown) press(l, m, p.aAt);
        }
        if (state.jams.length && state.jams.some((j) => j.end <= ctx.time)) state.jams = state.jams.filter((j) => j.end > ctx.time);
        if (round.phase === 'poster') { if (since > POSTER_SEC + (KINDS[round.kind].hint ? 0.35 : 0)) open(); } else if (round.phase === 'seek') {
          const left = firstAt >= 0 ? firstAt + AFTER_FIRST - since : LIMIT - since;
          ctx.hud({ timer: Math.max(0, Math.ceil(left)) });
          if (left <= 0 || order === n) reveal();
        } else if (since > REVEAL) { if (round.no + 1 < kinds.length) begin(round.no + 1); else end(); }
      },

      bot(pid, pad, dt) {
        const l = state.lenses.find((o) => o.id === pid)!, m = minds.get(pid)!, skill = ctx.skill(pid), { round } = state;
        if (round.phase !== 'seek' || ctx.finished) { pad.x *= 0.9; pad.y *= 0.9; return; }
        const t = ctx.time - round.t0;
        m.think -= dt;
        const go = (x: number, y: number, ease: number) => { const dx = x - l.x, dy = y - l.y, d = Math.hypot(dx, dy); if (d < 6) { pad.x = pad.y = 0; return d; } const f = Math.min(1, 0.25 + d / ease); pad.x = (dx / d) * f; pad.y = (dy / d) * f; return d; };
        if (l.st === 'found') {
          // Hangs around the ones still looking, some of them with intent.
          if (m.think <= 0) { m.think = rng.range(0.6, 1.4); const o = rng.pick(state.lenses.filter((q) => q.st !== 'found' || q === l)); m.tx = o === l ? rng.range(300, 1600) : o.x + rng.range(-120, 120); m.ty = o === l ? rng.range(300, 900) : o.y + rng.range(-120, 120); }
          const d = go(m.tx, m.ty, 420);
          if (l.rdy && d < 90 && m.nerve > 0.3 && state.lenses.some((o) => o.st !== 'found' && Math.hypot(o.x - l.x, o.y - l.y) < 260) && rng.chance(0.05)) pad.tapA();
          return;
        }
        // Once somebody has it, everybody has seen roughly where to look.
        if (firstAt >= 0 && m.findAt > firstAt + 3) m.findAt = since + rng.range(0.4, 4.2) * (1.6 - skill);
        if (since > m.findAt) {
          const i = l.got & 1 ? 1 : 0, s = crowd[i]!;
          place(round.kind, s, t + 0.12 * skill, spot);
          const off = 26 * (1 - skill), d = go(spot.x + Math.sin(t * 3 + m.nerve * 9) * off, spot.y - middle(s) + Math.cos(t * 2.4) * off, 300);
          if (d < 52) { m.press += dt; if (m.press > 0.16 + (1 - skill) * 0.3) { m.press = 0; pad.tapA(); } }
          return;
        }
        if (m.think <= 0) {
          m.think = rng.range(0.35, 0.95);
          // Reads along a row for a while, then jumps somewhere else.
          if (rng.chance(0.62)) { m.tx = clamp(l.x + rng.range(120, 380) * (m.nerve > 0.5 ? 1 : -1), 90, 1830); m.ty = clamp(l.y + rng.range(-70, 70), 220, 980); if (m.tx < 150 || m.tx > 1770) m.nerve = 1 - m.nerve; } else { m.tx = rng.range(150, 1780); m.ty = rng.range(220, 980); }
          if (m.ty > POSTER.y - 60) m.tx = Math.max(m.tx, 460);
          if (since > 0.9 && rng.chance((1 - skill) * 0.09)) pad.tapA();
        }
        go(m.tx, m.ty, 420);
      },
      timeout: () => ({ scores: Object.fromEntries(ctx.ids.map((id) => [id, minds.get(id)!.pts])) }),
    };
  },
});
