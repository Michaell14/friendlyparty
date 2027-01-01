import { defineLogic, type ControllerSpec, type GameResult, type Pid } from '@/shared/types';
import { approach, clamp, stick } from '@/shared/math';
import { BTN_R, BUTTONS, CARRY, CHUTE, D, HANG, HIGH, HOLD, inChute, LOW, needFor, PILES, PILE_R, startAt, W } from './pit';

export const LEN = 60;
const TURBO = 20, RUN = 4.7, JUMP = 9.2, GRAVITY = 25, BODY = 0.6;
/** Claw timing: opening, going down, closing. The way up and the wait fill the rest of the cycle. */
const OPEN = 0.22, DOWN = 0.38, SHUT = 0.16, CYCLE = 1.3;
/** Seconds a toy can hold its breath in a pile, and before it may dive in again. */
const BREATH = 3, AIRING = 8;
/** Knocks from inside the prize tray until the glass gives. A broken button is quicker. */
export const KNOCKS = 5;

export interface Toy {
  id: Pid;
  x: number; z: number; alt: number;
  /** held = in the claw, hang = on somebody's legs, fall = let go, hide = in a pile, out = in the prize tray */
  st: 'run' | 'held' | 'hang' | 'fall' | 'flop' | 'hide' | 'out';
  safe: boolean;
  tp: number;
}
export interface State {
  need: number;
  claw: { x: number; y: number; z: number; st: 'move' | 'open' | 'down' | 'shut' | 'up' | 'carry' | 'let'; grip: number; dud: boolean };
  toys: Toy[];
  /** Hits left on every button: -1 = still dark, 0 = done. */
  btn: { left: number[]; done: number };
  /** Plushies left on every pile, 0..3. */
  piles: number[];
  /** Toys in the prize tray right now. */
  got: number;
  /** Who sits on which ring of the tray. */
  tray: (Pid | null)[];
}
interface Body { vx: number; vz: number; vy: number; t: number; safe: number; buffer: number; coyote: number; hits: number; saves: number; caught: number; outAt: number; cd: number; knocks: number; pad: string; pile: number; think: number; gx: number; gz: number; scared: number; tap: number; nerve: number; sprung: number; /** wriggles in the tank, so that five honest taps a second are as good as twelve */ juice: number; aim: number }

const r2 = (v: number) => Math.round(v * 100) / 100;
const RUN_PAD: ControllerSpec = { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'JUMP' }] };
const HANG_PAD: ControllerSpec = { kind: 'pad', stick: true, note: 'Let go before the chute', buttons: [{ id: 'a', label: 'PULL' }, { id: 'b', label: 'LET GO' }] };
const HELD_PAD: ControllerSpec = { kind: 'tap', label: 'WRIGGLE!' };
const knockPad = (ready: boolean, left: number): ControllerSpec => ({ kind: 'pad', title: 'You are a prize now', note: left > 1 ? `${left} knocks free you` : 'One more knock', buttons: [{ id: 'a', label: 'KNOCK', disabled: !ready }] });

export default defineLogic<State>({
  create(ctx) {
    const solo = ctx.solo!, crew = ctx.ids.filter((id) => id !== solo), n = crew.length, size = clamp((n - 3) / 4, 0, 1), rng = ctx.rng;
    const need = needFor(n), HITS = [5, 10, 14, 16, 19][clamp(n - 3, 0, 4)]!, LIT = n > 3 ? 2 : 1;
    const order = rng.shuffle([0, 1, 2, 3, 4]);
    const state: State = {
      need, got: 0,
      claw: { x: 0, y: HIGH, z: 0.4, st: 'move', grip: 1, dud: false },
      toys: crew.map((id, i) => ({ id, ...startAt(i, n), alt: 0, st: 'run', safe: false, tp: 0 })),
      btn: { left: [-1, -1, -1, -1, -1], done: 0 },
      piles: PILES.map(() => 2),
      tray: crew.map(() => null),
    };
    const claw = state.claw, btn = state.btn;
    const bodies = new Map<Pid, Body>(crew.map((id) => [id, { vx: 0, vz: 0, vy: 0, t: 0, safe: 0, buffer: 0, coyote: 0, hits: 0, saves: 0, caught: 0, outAt: 0, cd: 0, knocks: 0, pad: '', pile: -1, think: rng.range(0, 0.4), gx: 0, gz: 0, scared: 0, tap: 0, nerve: rng.range(0.7, 1.3), sprung: 0, juice: 2, aim: -1 }]));
    const v = { x: 0, z: 0 }, chain: Toy[] = [], brain = { think: 0, target: null as Pid | null, ex: 0, ez: 0, press: 0 };
    let t = 0, cool = 1.6, soloPad = '', drops = 0, hudAt = 0;
    const turbo = () => ctx.time > LEN - TURBO;

    const soloSpec = (ready: boolean, load: boolean): ControllerSpec => ({ kind: 'pad', stick: true, ...(load ? { note: 'To the chute, front left!' } : {}), buttons: [{ id: 'a', label: 'DROP', disabled: !ready }] });
    ctx.control(crew, RUN_PAD); ctx.control(solo, soloSpec(true, false));
    const light = () => {
      const i = order.find((q) => btn.left[q]! < 0);
      if (i === undefined || btn.left.filter((q) => q > 0).length >= LIT) return;
      btn.left = btn.left.map((q, k) => (k === i ? HITS : q)); ctx.sfx('ding'); ctx.emit('lit', { i });
    };
    // With a bigger crew two buttons burn at once, so the crowd splits and the claw has to choose.
    for (let i = 0; i < LIT; i++) ctx.after(1.2 + i * 0.9, light);
    ctx.after(LEN - TURBO, () => {
      ctx.emit('news', { title: 'Turbo claw!', sub: 'Fresh plushies for everybody', color: '#ff5fb8' }); ctx.sfx('siren', { vol: 0.5 }); ctx.sfx('powerup');
      state.piles = PILES.map(() => 3); ctx.emit('restock', {});
    });

    /* ------------------------------------------------------------ claw */
    const step = (st: State['claw']['st']) => { claw.st = st; t = 0; };
    const link = () => { chain.forEach((c, i) => { c.x = r2(claw.x + (i === 1 ? -0.62 : i === 2 ? 0.62 : 0)); c.z = r2(claw.z + (i ? 0.12 * i : 0)); c.alt = r2(claw.y - HOLD - (i ? HANG + (i === 3 ? 0.7 : 0) : 0)); }); };
    function letGo(why: 'grip' | 'chute') {
      // The chute is a tight fit: two go down, whoever else hung on pops back out.
      const down = why === 'chute', all = chain.splice(0), lucky = down ? all.splice(2) : [];
      lucky.forEach((c, i) => { const b = bodies.get(c.id)!; c.st = 'fall'; b.t = 0; b.vy = 7; b.vx = 5 + i * 1.5; b.vz = -4 + i * 2; b.saves++; ctx.sfx('pop'); });
      for (const c of all) {
        const b = bodies.get(c.id)!;
        c.st = 'fall'; b.vy = 0; b.vx = down ? 0 : v.x * 0.5; b.vz = down ? 0 : v.z * 0.5; b.t = down ? 1 : 0;
        // Everybody who hung on when the grip gave out has saved a friend.
        if (!down && c !== all[0]) b.saves++;
      }
      claw.dud = false; step('let'); cool = down ? 1.5 : 0.8;
      ctx.sfx(down ? 'arrow' : 'boing'); ctx.emit(down ? 'chute' : 'slip', { lucky: lucky.map((c) => c.id), ids: all.map((c) => c.id), x: claw.x, z: claw.z });
      if (!down && all.length) { ctx.sfx('cheer', { vol: 0.6 }); ctx.buzz(solo, 'lose'); }
    }
    function snatch() {
      const near = state.toys.filter((c) => (c.st === 'run' || c.st === 'flop') && !c.safe && Math.hypot(c.x - claw.x, c.z - claw.z) < (c.alt > 0.45 ? 1.1 : 1.65) && c.alt < 1.7);
      const pile = PILES.findIndex((p, i) => state.piles[i]! > 0 && Math.hypot(p.x - claw.x, p.z - claw.z) < PILE_R + 0.25);
      if (near.length) {
        near.sort((a, b) => Math.hypot(a.x - claw.x, a.z - claw.z) - Math.hypot(b.x - claw.x, b.z - claw.z));
        const c = near[0]!, b = bodies.get(c.id)!;
        c.st = 'held'; c.alt = 0; b.caught++; b.vx = b.vz = b.vy = 0; b.pad = ''; chain.push(c); claw.grip = 1;
        ctx.control(c.id, HELD_PAD); ctx.buzz(c.id, 'hit'); ctx.buzz(solo, 'win');
        ctx.sfx('catch'); ctx.sfx('gasp', { vol: 0.7 }); ctx.emit('grab', { id: c.id });
      } else if (pile >= 0) {
        // A handful of polyester. The pile gets smaller, and whoever sat in the last bit of it is in plain sight.
        state.piles = state.piles.map((q, i) => (i === pile ? q - 1 : q)); claw.dud = true;
        ctx.sfx('steal', { vol: 0.6 }); ctx.sfx('aww', { vol: 0.5 }); ctx.emit('dud', { i: pile });
        if (state.piles[pile] === 0) for (const c of state.toys) if (c.st === 'hide' && bodies.get(c.id)!.pile === pile) popOut(c);
      } else { ctx.sfx('clank', { vol: 0.5, rate: 1.3 }); ctx.emit('miss', { x: claw.x, z: claw.z }); }
    }
    function runClaw(dt: number) {
      const pad = ctx.pad(solo), s = stick(pad), fast = (turbo() ? 1.22 : 1) * (1 + size * 0.18), carry = claw.st === 'carry' || claw.st === 'up';
      t += dt; cool -= dt;
      const free = claw.st === 'move' || carry || claw.st === 'let', slow = claw.st === 'carry' ? Math.max(0.34, 0.54 - 0.08 * (chain.length - 1)) : claw.st === 'up' ? 0.35 : 1;
      const top = 7.9 * fast * slow, acc = (free ? 19 : 26) * dt;
      v.x = approach(v.x, free ? s.x * top : 0, acc); v.z = approach(v.z, free ? s.y * top : 0, acc);
      claw.x += v.x * dt; claw.z += v.z * dt;
      if (Math.abs(claw.x) > W - 0.7) { claw.x = clamp(claw.x, -W + 0.7, W - 0.7); v.x = 0; }
      if (Math.abs(claw.z) > D - 0.6) { claw.z = clamp(claw.z, -D + 0.6, D - 0.6); v.z = 0; }
      if (claw.st === 'move') {
        claw.y = approach(claw.y, HIGH, 9 * dt);
        if ((pad.aDown || (pad.a && cool < -0.1)) && cool <= 0) { step('open'); drops++; ctx.sfx('robot', { vol: 0.5 }); ctx.emit('open', {}); }
      } else if (claw.st === 'open') { if (t >= OPEN) { step('down'); ctx.sfx('reel'); } }
      else if (claw.st === 'down') { const k = clamp(t / DOWN, 0, 1); claw.y = HIGH + (LOW - HIGH) * k * k * (3 - 2 * k); if (k >= 1) { step('shut'); snatch(); } }
      else if (claw.st === 'shut') { if (t >= SHUT) step('up'); }
      else if (claw.st === 'up') {
        const load = chain.length > 0 || claw.dud, to = load ? CARRY : HIGH;
        claw.y = approach(claw.y, to, (load ? 5.6 : 8.4) * fast * dt);
        if (claw.y >= to) { if (chain.length) { step('carry'); ctx.sfx('crank', { vol: 0.6 }); } else { if (claw.dud) { claw.dud = false; ctx.emit('toss', { x: claw.x, z: claw.z }); ctx.sfx('throw', { vol: 0.5 }); } step('move'); cool = Math.max(0.12, CYCLE / fast - OPEN - DOWN - SHUT - 0.9); } }
      } else if (claw.st === 'let') { claw.y = approach(claw.y, HIGH, 5 * dt); if (t > 0.35 && cool <= 0) step('move'); }

      if (chain.length) {
        // Cheap spring, tired motor: it lets go by itself after a while, and sooner if somebody helps.
        const weak = ctx.time < 16 ? 2 : turbo() ? 0.62 : 0.8;
        if (claw.st === 'carry') claw.grip -= dt * weak * (0.1 + 0.34 * (chain.length - 1) * (1 - size * 0.35));
        chain.forEach((c, i) => {
          const b = bodies.get(c.id)!, taps = ctx.pad(c.id).taps;
          b.juice = Math.min(2, b.juice + 6 * dt);
          if (!taps) return;
          const use = Math.min(taps, b.juice); b.juice -= use;
          claw.grip -= use * (i ? 0.024 : 0.03) * weak * (1 - size * 0.12); ctx.emit('wriggle', { id: c.id });
        });
        for (let i = chain.length - 1; i > 0; i--) if (ctx.pad(chain[i]!.id).bDown) { const c = chain.splice(i, 1)[0]!; c.st = 'fall'; bodies.get(c.id)!.vy = 0; bodies.get(c.id)!.t = 0; ctx.sfx('drop', { vol: 0.5 }); }
        link();
        if (claw.grip <= 0) letGo('grip');
        else if (claw.st === 'carry' && inChute(claw.x, claw.z, -0.45)) letGo('chute');
      }
      const ready = claw.st === 'move' && cool <= 0, key = chain.length ? 'carry' : `${ready}`;
      if (key !== soloPad) { soloPad = key; ctx.control(solo, soloSpec(ready, chain.length > 0)); }
      claw.x = r2(claw.x); claw.z = r2(claw.z); claw.y = r2(claw.y); claw.grip = r2(Math.max(0, claw.grip));
    }

    /* ------------------------------------------------------------ toys */
    function popOut(c: Toy) {
      const b = bodies.get(c.id)!, a = rng.range(0, Math.PI * 2);
      c.st = 'run'; b.cd = AIRING; b.vy = 6.5; c.alt = 0.05; b.vx = Math.cos(a) * 4; b.vz = Math.sin(a) * 4; b.pile = -1;
      ctx.sfx('pop'); ctx.emit('pop', { id: c.id });
    }
    function setPad(c: Toy) {
      const b = bodies.get(c.id)!, key = c.st === 'out' ? `out${b.cd <= 0}${b.knocks}` : c.st === 'hang' ? 'hang' : c.st === 'held' ? 'held' : 'run';
      if (key === b.pad) return;
      b.pad = key;
      ctx.control(c.id, c.st === 'out' ? knockPad(b.cd <= 0, KNOCKS - b.knocks) : c.st === 'hang' ? HANG_PAD : c.st === 'held' ? HELD_PAD : RUN_PAD);
    }
    function runToy(c: Toy, dt: number) {
      const b = bodies.get(c.id)!, pad = ctx.pad(c.id), s = stick(pad);
      setPad(c);
      b.cd -= dt;
      if (c.st === 'held' || c.st === 'hang') return;
      if (c.st === 'out') {
        if (pad.aDown && b.cd <= 0) {
          b.cd = 3.2; const push = 3.4 - size; v.x += rng.sign() * push; v.z += rng.range(-1, 1) * push * 0.5; if (chain.length) claw.grip -= 0.05;
          ctx.sfx('wood', { rate: 0.8 }); ctx.sfx('hit_soft', { vol: 0.5 }); ctx.emit('knock', { id: c.id, n: ++b.knocks });
          if (b.knocks >= KNOCKS) escape(c);
        }
        return;
      }
      if (c.safe && (b.safe -= dt) <= 0) c.safe = false;
      if (c.st === 'fall') {
        b.vy -= GRAVITY * dt; c.alt += b.vy * dt; c.x += b.vx * dt; c.z += b.vz * dt;
        if (b.t === 1) {
          if (c.alt < -2.6) { c.st = 'out'; c.tp++; c.alt = 0; b.outAt = ctx.time; b.cd = 1.5; b.knocks = 0; state.got++; state.tray[state.tray.indexOf(null)] = c.id; ctx.sfx('chest'); ctx.sfx('retro_down'); ctx.buzz(c.id, 'lose'); ctx.emit('won', { id: c.id, got: state.got }); }
        } else { bounds(c, b); if (c.alt <= 0) { c.alt = 0; c.st = 'flop'; b.t = 0.45; b.safe = 1.7; c.safe = true; ctx.sfx('squash', { vol: 0.6 }); ctx.emit('land', { id: c.id, hard: true }); } }
        return;
      }
      if (c.st === 'flop') { if ((b.t -= dt) <= 0) c.st = 'run'; return; }
      if (c.st === 'hide') {
        const p = PILES[b.pile]!;
        b.t -= dt; b.gx = 0;
        c.x = r2(p.x + Math.sin(ctx.time * 2 + b.nerve * 9) * 0.35); c.z = r2(p.z + 0.2);
        if (b.t <= 0 || pad.aDown || Math.hypot(s.x, s.y) > 0.6 && b.t < BREATH - 0.7) { if (b.t <= 0) ctx.sfx('snow_hit', { rate: 1.4 }); popOut(c); if (Math.hypot(s.x, s.y) > 0.4) { b.vx = s.x * 5; b.vz = s.y * 5; } }
        return;
      }
      const ground = c.alt <= 0, to = RUN * (ground ? 1 : 1.3);
      b.vx = approach(b.vx, s.x * to, (ground ? 44 : 15) * dt); b.vz = approach(b.vz, s.y * to, (ground ? 44 : 15) * dt);
      c.x += b.vx * dt; c.z += b.vz * dt;
      bounds(c, b);
      b.buffer = pad.aDown ? 0.14 : b.buffer - dt; b.coyote = ground ? 0.1 : b.coyote - dt;
      if (b.buffer > 0 && b.coyote > 0) { b.vy = JUMP; b.buffer = b.coyote = 0; ctx.sfx('jump', { vol: 0.35, rate: rng.range(1.1, 1.4) }); ctx.emit('jump', { id: c.id }); }
      if (!ground || b.vy > 0) {
        b.vy -= GRAVITY * dt; c.alt += b.vy * dt;
        // Somebody's feet within reach: hold on.
        const h = chain[0];
        if (h && h !== c && claw.st === 'carry' && chain.length < 4 && Math.hypot(h.x - c.x, h.z - c.z) < 1.25 && c.alt > 0.6) {
          c.st = 'hang'; b.vx = b.vz = b.vy = 0; chain.push(c); link(); ctx.sfx('pickup'); ctx.buzz([c.id, h.id], 'tick'); ctx.emit('hang', { id: c.id, on: h.id }); return;
        }
        if (c.alt <= 0) land(c, b);
      }
      c.x = r2(c.x); c.z = r2(c.z); c.alt = r2(c.alt);
    }
    /** Every dead button jams the prize door: whoever sat in the tray longest is back in the game. Enough knocks do the same. */
    function escape(who?: Toy) {
      const c = who ?? state.toys.filter((q) => q.st === 'out').sort((a, b) => bodies.get(a.id)!.outAt - bodies.get(b.id)!.outAt)[0];
      if (!c) return;
      const b = bodies.get(c.id)!;
      state.got--; state.tray[state.tray.indexOf(c.id)] = null; c.st = 'fall'; c.tp++; c.x = r2(rng.range(-2.5, 3.5)); c.z = r2(rng.range(0.6, 1.8)); c.alt = 7; b.vx = b.vz = 0; b.vy = 1; b.t = 0; b.outAt = 0; b.cd = 0;
      ctx.sfx('cheer', { vol: 0.7 }); ctx.sfx('whoosh'); ctx.buzz(c.id, 'win'); ctx.emit('free', { id: c.id, x: c.x, z: c.z });
    }
    function land(c: Toy, b: Body) {
      c.alt = 0; b.vy = 0;
      const i = BUTTONS.findIndex((w, k) => btn.left[k]! > 0 && Math.hypot(w.x - c.x, w.z - c.z) < BTN_R), q = BUTTONS[i];
      if (q && ctx.time - b.sprung > 0.4 && !ctx.finished) {
        const left = btn.left[i]! - 1;
        b.sprung = ctx.time; b.hits++; btn.left = btn.left.map((w, k) => (k === i ? left : w));
        // The button throws you off again, so everybody gets a turn.
        const a = Math.atan2(c.z - q.z, c.x - q.x) + rng.range(-0.6, 0.6); b.vy = 7.4; c.alt = 0.05; b.vx = Math.cos(a) * 5.2 - Math.sign(q.x) * 1; b.vz = Math.sin(a) * 4 - Math.sign(q.z) * 2;
        ctx.sfx('retro_hit', { rate: 1 + (HITS - left) * 0.1 }); ctx.sfx('spring', { vol: 0.4 }); ctx.buzz(c.id); ctx.emit('press', { id: c.id, i, left });
        if (left <= 0) {
          btn.done++;
          ctx.sfx('correct'); ctx.sfx('powerdown', { vol: 0.5 }); ctx.emit('done', { i, n: btn.done, id: c.id });
          if (btn.done >= 5) end(1); else {
            ctx.after(1.6, light); escape();
            if (btn.done === 4 && Math.abs(ctx.time - (LEN - TURBO)) > 2.2) ctx.emit('news', { title: 'Last button!', sub: 'Then it is out of order', color: '#7dffb0' });
          }
        }
        return;
      }
      const p = b.cd <= 0 ? PILES.findIndex((q2, k) => state.piles[k]! > 0 && Math.hypot(q2.x - c.x, q2.z - c.z) < PILE_R) : -1;
      if (p >= 0) { c.st = 'hide'; b.pile = p; b.t = BREATH; b.vx = b.vz = 0; ctx.sfx('snow_hit', { vol: 0.6 }); ctx.emit('dive', { id: c.id, i: p }); return; }
      ctx.emit('land', { id: c.id });
    }
    function bounds(c: Toy, b: Body) {
      if (Math.abs(c.x) > W - BODY) { c.x = clamp(c.x, -W + BODY, W - BODY); b.vx *= -0.2; }
      if (Math.abs(c.z) > D - BODY) { c.z = clamp(c.z, -D + BODY, D - BODY); b.vz *= -0.2; }
      // Glass around the chute; nobody falls in on their own.
      if (inChute(c.x, c.z, BODY)) {
        const ox = CHUTE.x + CHUTE.w / 2 + BODY - c.x, oz = c.z - (CHUTE.z - CHUTE.d / 2 - BODY);
        if (ox < oz) { c.x += ox; b.vx = Math.max(0, b.vx); } else { c.z -= oz; b.vz = Math.min(0, b.vz); }
      }
    }
    function crowd() {
      const run = state.toys.filter((c) => c.st === 'run' || c.st === 'flop');
      for (let i = 0; i < run.length; i++) for (let j = i + 1; j < run.length; j++) {
        const a = run[i]!, b = run[j]!, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.01;
        if (d < 1.15 && Math.abs(a.alt - b.alt) < 1) { const p = (1.15 - d) * 0.2; a.x = r2(a.x - (dx / d) * p); a.z = r2(a.z - (dz / d) * p); b.x = r2(b.x + (dx / d) * p); b.z = r2(b.z + (dz / d) * p); }
      }
    }

    /* ------------------------------------------------------------ end */
    const hud = () => ctx.hud({ label: `Buttons ${btn.done}/5`, scores: { ...Object.fromEntries(state.toys.map((c) => [c.id, c.st === 'out' ? 'out' : bodies.get(c.id)!.hits])), [solo]: `${state.got}/${need} toys` }, out: state.toys.filter((c) => c.st === 'out').map((c) => c.id) });
    hud(); ctx.hud({ timer: LEN });
    function result(winner: number): GameResult {
      const scores: Record<Pid, number> = { [solo]: (winner === 0 ? 1000 : 0) + state.got * 10 + drops * 0.01 }, display: Record<Pid, string> = { [solo]: `${state.got} of ${need} toys` }, stats: Record<Pid, Record<string, number>> = { [solo]: { hits: state.got } };
      for (const c of state.toys) {
        const b = bodies.get(c.id)!, time = b.outAt || ctx.time;
        scores[c.id] = r2((winner === 1 ? 1000 : 0) + b.hits * 10 + b.saves * 15 + time * 0.2 + (c.st === 'out' ? 0 : 5) - b.caught * 0.5);
        display[c.id] = `${b.hits} hit${b.hits === 1 ? '' : 's'}${b.saves ? `, ${b.saves} rescue${b.saves === 1 ? '' : 's'}` : ''}`; stats[c.id] = { hits: b.hits, falls: b.caught };
      }
      return { scores, winner, display, stats };
    }
    function end(winner: number) {
      if (ctx.finished) return;
      hud(); ctx.hud({ timer: null, ...(winner ? { out: [], scores: { ...Object.fromEntries(state.toys.map((c) => [c.id, bodies.get(c.id)!.hits])), [solo]: `${state.got}/${need} toys` } } : {}) }); ctx.sfx('cheer_big'); if (winner) ctx.sfx('static_burst');
      ctx.finish(result(winner), { outro: 3.8, banner: winner ? 'OUT OF ORDER!' : state.got >= need ? 'JACKPOT!' : 'CLOSING TIME!' });
    }

    /* ------------------------------------------------------------ bots */
    function botClaw(pad: { x: number; y: number; tapA(): void }, dt: number) {
      const skill = ctx.skill(solo);
      if (claw.st === 'carry' || (claw.st === 'up' && chain.length)) { const dx = CHUTE.x + 0.2 - claw.x, dz = CHUTE.z - claw.z, d = Math.hypot(dx, dz) || 1; pad.x = dx / d; pad.y = dz / d; return; }
      if (claw.st !== 'move') { pad.x = pad.y = 0; brain.press = 0; return; }
      if ((brain.think -= dt) <= 0) {
        brain.think = rng.range(0.5, 1) * (1.4 - skill * 0.6);
        let best = -99, id: Pid | null = null;
        for (const c of state.toys) {
          if ((c.st !== 'run' && c.st !== 'flop') || (c.safe && bodies.get(c.id)!.safe > 0.7)) continue;
          const way = Math.hypot(c.x - claw.x, c.z - claw.z), home = Math.hypot(c.x - CHUTE.x, c.z - CHUTE.z);
          const score = -way * 0.7 - home * 0.35 * skill + (BUTTONS.some((q, k) => btn.left[k]! > 0 && Math.hypot(q.x - c.x, q.z - c.z) < 1.6) ? 1.6 : 0) + (c.id === brain.target ? 1.2 : 0) + rng.range(0, 2);
          if (score > best) { best = score; id = c.id; }
        }
        brain.target = id; brain.ex = rng.gauss() * (1.1 - skill) * 0.6; brain.ez = rng.gauss() * (1.1 - skill) * 0.5;
      }
      const c = state.toys.find((q) => q.id === brain.target);
      let gx = 0, gz = 0;
      if (c && c.st !== 'hide') { const b = bodies.get(c.id)!, lead = 0.6 * skill; gx = c.x + b.vx * lead + brain.ex; gz = c.z + b.vz * lead + brain.ez; }
      else { const i = state.toys.some((q) => q.st === 'hide') ? bodies.get(state.toys.find((q) => q.st === 'hide')!.id)!.pile : -1; if (i >= 0) { gx = PILES[i]!.x + 1.2; gz = PILES[i]!.z + 0.6; } }
      const dx = gx - claw.x, dz = gz - claw.z, d = Math.hypot(dx, dz), stop = Math.hypot(v.x, v.z) ** 2 / 30;
      const go = d < 0.18 ? 0 : clamp((d - stop) * 1.6, 0.12, 1);
      pad.x = d ? (dx / d) * go : 0; pad.y = d ? (dz / d) * go : 0;
      if (c && d < 1 && cool <= 0 && !c.safe) { if ((brain.press += dt) > 0.03 + (1 - skill) * 0.3) { pad.tapA(); brain.press = 0; } } else brain.press = Math.max(0, brain.press - dt);
    }
    function botToy(c: Toy, pad: { x: number; y: number; tapA(): void; tapB(): void }, dt: number) {
      const b = bodies.get(c.id)!, skill = ctx.skill(c.id), toClaw = Math.hypot(c.x - claw.x, c.z - claw.z);
      if (c.st === 'held' || c.st === 'hang') {
        pad.x = pad.y = 0;
        if ((b.tap -= dt) <= 0) { b.tap = 1 / (3.6 + skill * 3) * rng.range(0.7, 1.4); pad.tapA(); }
        // Friendship has limits.
        if (c.st === 'hang' && Math.hypot(claw.x - CHUTE.x, claw.z - CHUTE.z) < 2.4 && claw.grip > 0.12 && rng.chance((2 + skill * 9) * dt)) pad.tapB();
        return;
      }
      if (c.st === 'out') { if (b.cd <= 0 && rng.chance(0.8 * dt)) pad.tapA(); return; }
      if (c.st === 'hide') { pad.x = pad.y = 0; if (b.t < 2.2 && toClaw > 3.5 && rng.chance(1.5 * dt)) { pad.tapA(); b.scared = 0; } return; }
      const danger = (claw.st === 'open' || claw.st === 'down') && toClaw < 1.9 && !c.safe, looming = claw.st === 'move' && toClaw < 1.7 && !c.safe;
      if (danger && b.scared <= 0 && rng.chance((1.2 + skill * 7) * dt)) { b.scared = 0.6; const a = Math.atan2(c.z - claw.z, c.x - claw.x) + rng.range(-0.7, 0.7); b.gx = c.x + Math.cos(a) * 3.5; b.gz = c.z + Math.sin(a) * 3.5; if (Math.abs(b.gx) > W || Math.abs(b.gz) > D) { b.gx = -c.x * 0.4; b.gz = -c.z * 0.4; } b.think = 0.6; if (c.alt <= 0) pad.tapA(); }
      b.scared -= dt;
      if ((b.think -= dt) <= 0) {
        b.think = rng.range(0.25, 0.6) * (1.5 - skill * 0.7);
        const h = chain[0];
        // Sticks with one button until it is done or the claw comes too close, then takes the better of the rest.
        if (b.aim < 0 || btn.left[b.aim]! <= 0 || rng.chance(0.12)) { let best = 99; b.aim = -1; BUTTONS.forEach((q, k) => { if (btn.left[k]! <= 0) return; const cost = Math.hypot(q.x - c.x, q.z - c.z) + (Math.hypot(q.x - claw.x, q.z - claw.z) < 2.5 ? 3 * skill : 0) + rng.range(0, 7); if (cost < best) { best = cost; b.aim = k; } }); }
        const lit = BUTTONS[b.aim] ?? { x: 0, z: 0 };
        const pile = PILES.findIndex((p, i) => state.piles[i]! > 0 && Math.hypot(p.x - c.x, p.z - c.z) < 3.2);
        if (h && claw.st === 'carry' && Math.hypot(h.x - c.x, h.z - c.z) < 4.5 + skill * 4.5 && b.nerve > 0.74) { b.gx = h.x + v.x * 0.35; b.gz = h.z + v.z * 0.35; }
        else if (looming && pile >= 0 && b.cd <= 0 && rng.chance(0.35 + skill * 0.4)) { b.gx = PILES[pile]!.x; b.gz = PILES[pile]!.z; b.think = 0.9; }
        else if (looming && rng.chance(skill)) { const a = Math.atan2(c.z - claw.z, c.x - claw.x) + rng.range(-1, 1); b.gx = c.x + Math.cos(a) * 3; b.gz = c.z + Math.sin(a) * 3; }
        else if (rng.chance(0.5 + skill * 0.4)) { b.gx = lit.x + rng.range(-0.3, 0.3); b.gz = lit.z + rng.range(-0.3, 0.3); }
        else { b.gx = rng.range(-W + 1, W - 1); b.gz = rng.range(-D + 1, D - 1); }
        b.gx = clamp(b.gx, -W + 0.7, W - 0.7); b.gz = clamp(b.gz, -D + 0.7, D - 0.7);
      }
      const dx = b.gx - c.x, dz = b.gz - c.z, d = Math.hypot(dx, dz);
      pad.x = d > 0.2 ? (dx / d) * Math.min(1, d) : 0; pad.y = d > 0.2 ? (dz / d) * Math.min(1, d) : 0;
      if (c.alt > 0) return;
      const q = b.aim >= 0 && btn.left[b.aim]! > 0 ? BUTTONS[b.aim]! : null, h = chain[0];
      if (q && Math.hypot(q.x - c.x, q.z - c.z) < 1.5 && Math.hypot(q.x - b.gx, q.z - b.gz) < 0.6 && rng.chance((2.5 + skill * 5) * dt)) pad.tapA();
      else if (h && claw.st === 'carry' && Math.hypot(h.x - c.x, h.z - c.z) < 1.45 && b.nerve > 0.74 && rng.chance((3 + skill * 6) * dt)) pad.tapA();
      else if (b.think > 0.3 && b.cd <= 0 && PILES.some((p, i) => state.piles[i]! > 0 && Math.hypot(p.x - b.gx, p.z - b.gz) < 0.1 && Math.hypot(p.x - c.x, p.z - c.z) < 1.8)) pad.tapA();
      else if (rng.chance(0.12 * dt)) pad.tapA();
    }

    return {
      state,
      tick(dt) {
        if (ctx.finished) return;
        runClaw(dt);
        for (const c of state.toys) { runToy(c, dt); if (ctx.finished) return; }
        crowd();
        if (ctx.time >= hudAt) { hudAt = ctx.time + 0.2; hud(); }
        if (state.got >= need) { end(0); return; }
        const left = LEN - ctx.time;
        ctx.hud({ timer: Math.max(0, Math.ceil(left)) });
        if (left > 0 && left <= 5 && Math.ceil(left) !== Math.ceil(left + dt)) ctx.sfx('time_low', { vol: 0.7 });
        // Hiding until closing time wins nothing: the machine still works, so the toys belong to the claw.
        if (left <= 0) end(0);
      },
      bot(pid, pad, dt) { if (pid === solo) botClaw(pad, dt); else botToy(state.toys.find((c) => c.id === pid)!, pad, dt); },
      timeout: () => result(0),
    };
  },
});
