import { type BotPad, type ControllerSpec, defineLogic, type Pid } from '@/shared/types';
import { clamp, pushCircleFromBox, stick, wrapAngle } from '@/shared/math';
import { CONE, D, EXITS, FURNITURE, INSIDE, inWall, LONG, NEAR, RELICS, roomOf, ROOMS, route, sees, SHORT, W } from './house';

const LIMIT = 65, WITCHING = 42;               // the clock strikes and everyone who was burned comes back
const GLASS = [0, 0, 14, 26, 38];              // when the glass lifts off each heirloom, in a random order
const RETURN = 60, AWAY = 10;                  // essence of a ghost that comes back, and after how long
const WALK = 5.3, SLOW = 3.2;                  // the watchman, without and with the bright beam
const FLOAT = 6.2, LADEN = 3, BRICK = 0.5;   // a ghost, one with an heirloom, and how much is left inside a wall
const DRAIN = 32, CHARGE = 17, WAKE = 22;      // battery per second; how full it must be to switch on again
const BOO_REACH = 3.3, BOO_CD = 9, MISS_CD = 3.5, DAZE = 1.05, WARY = 3; // after a scare he cannot be scared again for a while
const GRIP = 0.3;                              // seconds in the beam before an heirloom slips
const REGRAB = 0.7;                            // seconds to pick up one that lies on the floor
const KNOCK_CD = 4;
/** By number of ghosts: strength of the beam per second, seconds to lift an heirloom. */
const BURN: Record<number, number> = { 3: 14.5, 4: 18.5, 5: 25, 6: 31, 7: 36.5 };
const LIFT: Record<number, number> = { 3: 2, 4: 2.3, 5: 2.6, 6: 2.95, 7: 3.3 };

export interface Watchman { id: Pid; x: number; z: number; dir: number; beam: boolean; battery: number; dazed: boolean; /** battery empty, waiting for the lamp to wake */ flat: boolean; walk: number }
export interface Ghost { id: Pid; x: number; z: number; dir: number; essence: number; /** 0 unseen .. 1 in plain sight */ lit: number; burn: boolean; /** heirloom being lifted, or -1 */ haunt: number; /** heirloom in hand, or -1 */ has: number; out: boolean }
export interface Relic { id: number; x: number; z: number; tp: number; /** lifted this far, 0..1 */ prog: number; by: Pid | null; home: boolean; /** still under its glass */ shut: boolean; gone: boolean; /** rattled by someone who is out */ knock: number }
export interface State { man: Watchman; ghosts: Ghost[]; relics: Relic[]; witching: boolean; /** the door that slammed last and stays shut, or -1 */ slam: number }

/** Things only the server needs to know about a ghost. */
interface Soul { boo: number; tick: number; room: number; reveal: number; grip: number; carried: number; lifts: number; think: number; gx: number; gz: number; pace: number; target: number; exit: number; nerve: number; /** seconds spent waiting for him to look away, then seconds of rushing in regardless */ wait: number; rush: number; booed: number; burnt: number; /** game time a burned ghost comes back */ back: number; /** the watchman is close */ near: boolean }

export default defineLogic<State>({
  create(ctx) {
    const crew = ctx.players.filter((p) => p.id !== ctx.solo), n = crew.length;
    const man: Watchman = { id: ctx.solo!, x: 0, z: 0, dir: 0, beam: false, battery: 100, dazed: false, flat: false, walk: 0 };
    const starts = ctx.rng.shuffle([[-11.2, -5.2], [-4.9, -3], [3, -3], [11.6, -3], [-11, 4.2], [11.4, 2.7], [-2.6, -6.2], [5.6, 6.4]] as [number, number][]);
    const ghosts: Ghost[] = crew.map((p, i) => ({ id: p.id, x: starts[i]![0], z: starts[i]![1], dir: 0, essence: 100, lit: 1, burn: false, haunt: -1, has: -1, out: false }));
    const relics: Relic[] = RELICS.map((q, id) => ({ id, x: q.x, z: q.z, tp: 0, prog: 0, by: null, home: true, shut: true, gone: false, knock: 0 }));
    const state: State = { man, ghosts, relics, witching: false, slam: -1 };
    const souls = new Map<Pid, Soul>(ghosts.map((g) => [g.id, { boo: 1.5, tick: 0, room: roomOf(g.x, g.z), reveal: 1.4, grip: 0, carried: 0, lifts: 0, think: ctx.rng.range(0, 0.9), gx: g.x, gz: g.z, pace: 1, target: -1, exit: 0, nerve: ctx.rng.range(0.8, 1.2), wait: 0, rush: 0, booed: 0, burnt: 0, back: 0, near: false }]));
    let daze = -WARY, hum = 0, burned = 0, lastHiss = 0;
    const mind = { think: 0, gx: 0, gz: 0, hold: 0, prey: null as Ghost | null, seen: 0, tour: 0, bored: 0, stroll: 0 };

    const left = () => relics.filter((r) => !r.gone).length, alive = () => ghosts.filter((g) => !g.out);
    const hud = () => ctx.hud({ timer: Math.max(0, Math.ceil(LIMIT - ctx.time)), label: '●'.repeat(5 - left()) + '○'.repeat(left()), scores: Object.fromEntries(ghosts.map((g) => [g.id, Math.ceil(g.essence)])), out: ghosts.filter((g) => g.out).map((g) => g.id) });
    ctx.control(man.id, { kind: 'pad', stick: true, title: 'You are the watchman', note: 'Hold the beam on ghosts', buttons: [{ id: 'a', label: 'BRIGHT BEAM' }] });
    /** The phone thumps when he is close. Not every phone can, and not every hand feels it, so it says so as well. */
    const note = (g: Ghost) => {
      const { near, lifts } = souls.get(g.id)!;
      if (g.has >= 0) return near ? 'He is close! Get out!' : 'Out into the moonlight!';
      return near ? 'He is close!' : lifts ? undefined : 'Hover beside an heirloom';
    };
    const spec = (g: Ghost, cooldown?: number): ControllerSpec => g.out
      ? { kind: 'pad', title: 'You are a draught now', note: 'Rattle things, fool him', endsAt: souls.get(g.id)!.back, buttons: [{ id: 'a', label: 'RATTLE', cooldown }] }
      : { kind: 'pad', stick: true, title: ROOMS[souls.get(g.id)!.room]!, note: note(g), buttons: [{ id: 'a', label: 'BOO!', cooldown }] };
    const tell = (g: Ghost) => ctx.control(g.id, spec(g, Math.max(0, souls.get(g.id)!.boo) || undefined));
    for (const g of ghosts) ctx.control(g.id, spec(g));
    hud();
    // Never the same two to begin with, and never two from the same side of the house.
    const first = ctx.rng.pick([[0, 4], [2, 3], [1, 3], [1, 4], [0, 2]]), order = [...first, ...ctx.rng.shuffle([0, 1, 2, 3, 4].filter((i) => !first.includes(i)))];
    function unveil(id: number) { const q = relics[id]!; if (!q.shut || ctx.finished) return; q.shut = false; ctx.emit('open', { id }); ctx.sfx('sparkle', { pan: q.x / 16, rate: 0.8 }); ctx.sfx('bell', { vol: 0.4 }); }
    order.forEach((id, i) => { if (GLASS[i]) ctx.after(GLASS[i]!, () => unveil(id)); else relics[id]!.shut = false; });
    mind.tour = order[0]!;
    /** A burned ghost seeps back in, on the far side of the house from the watchman. */
    function wake(g: Ghost) {
      if (!g.out || ctx.finished) return;
      const u = souls.get(g.id)!; g.out = false; g.essence = RETURN; const n = ghosts.indexOf(g) % 4; g.x = Math.sign(man.x || g.x || 1) * -(11.4 - (n >> 1) * 3.6 + ctx.rng.range(-0.6, 0.6)); g.z = (man.z > 0 ? -1 : 1) * (n % 2 && n < 2 ? -5.6 : 4.2 + (n % 2) * 1.6); g.lit = 1;
      u.reveal = 1.2; u.boo = 1; u.near = false; u.room = roomOf(g.x, g.z); u.target = -1; ctx.emit('return', { id: g.id, x: g.x, z: g.z }); ctx.sfx('ghost', { rate: 1.2, vol: 0.5, pan: g.x / 16 }); ctx.buzz(g.id, 'win'); tell(g); hud();
    }
    /** The witching hour: once a night, and early if there is nobody left to haunt the house. */
    function strike() {
      if (state.witching || ctx.finished) return;
      for (const g of ghosts) if (g.out) wake(g);
      hud(); state.witching = true; ctx.emit('witching', {}); ctx.sfx('gong'); ctx.sfx('sting_suspense'); ctx.banner('The witching hour', { sub: 'Faster hands, faster batteries.', color: '#b9a8ff', sec: 1.8 });
    }
    ctx.after(WITCHING, strike);

    function end(watch: boolean) {
      if (ctx.finished) return;
      man.beam = false; man.dazed = false;
      ctx.sfx(watch ? 'fanfare_small' : 'laugh', { rate: watch ? 1 : 0.8 }); ctx.sfx(watch ? 'bell' : 'ghost');
      const count = (k: number) => (k === 1 ? '1 heirloom' : `${k} heirlooms`);
      ctx.finish({
        winner: watch ? 0 : 1, scores: Object.fromEntries([[man.id, Math.round(burned)], ...ghosts.map((g) => [g.id, souls.get(g.id)!.carried * 10 + Math.round(souls.get(g.id)!.lifts * 4)] as const)]),
        display: Object.fromEntries([[man.id, `${count(left())} safe`], ...ghosts.map((g) => [g.id, `${count(souls.get(g.id)!.carried)} carried out`] as const)]),
        stats: Object.fromEntries([[man.id, { hits: ghosts.reduce((a, g) => a + souls.get(g.id)!.burnt, 0) }], ...ghosts.map((g) => { const u = souls.get(g.id)!; return [g.id, { hits: u.booed, falls: u.burnt, coins: u.carried }] as const; })]),
      }, { outro: 5.6, banner: watch ? (alive().length ? 'The heirlooms are safe!' : 'Not a ghost left!') : 'Every last heirloom!' });
    }

    function drop(g: Ghost) {
      const r = relics[g.has]; if (!r) return;
      g.has = -1; r.by = null; r.prog = 0; ctx.emit('drop', { id: r.id, by: g.id }); ctx.sfx('thud', { rate: 1.3, pan: r.x / 16 }); tell(g);
    }

    function patrol(dt: number) {
      const pad = ctx.pad(man.id), s = stick(pad), flip = daze > 0 ? -1 : 1;
      daze -= dt; man.dazed = daze > 0;
      const want = pad.a && !man.dazed && !man.flat;
      if (want !== man.beam) { man.beam = want; ctx.sfx(want ? 'laser_charge' : 'ui_toggle', { vol: want ? 0.45 : 0.4, rate: want ? 1.6 : 0.9, pan: man.x / 16 }); }
      man.battery = clamp(man.battery + (man.beam ? -DRAIN : CHARGE * (state.witching ? 1.4 : 1)) * dt, 0, 100);
      if (man.beam && man.battery <= 0) { man.flat = true; man.beam = false; ctx.emit('flat', {}); ctx.sfx('powerdown'); ctx.buzz(man.id, 'lose'); }
      if (man.flat && man.battery >= WAKE) { man.flat = false; ctx.sfx('ui_toggle', { rate: 1.3 }); }
      man.walk = 0;
      if (s.m > 0.05) {
        const a = Math.atan2(s.x * flip, s.y * flip), v = (man.beam ? SLOW : WALK) * s.m;
        // Turning takes a moment, more so with the heavy beam on.
        man.dir += wrapAngle(a - man.dir) * Math.min(1, (man.beam ? 7.5 : 13) * dt);
        man.x += Math.sin(a) * v * dt; man.z += Math.cos(a) * v * dt; man.walk = v;
      }
      const c = { x: clamp(man.x, -W + 0.75, W - 0.75), y: clamp(man.z, -D + 0.75, D - 0.75) };
      for (const list of [INSIDE, FURNITURE]) for (const b of list) pushCircleFromBox(c, 0.5, { x: b.x - b.w / 2, y: b.z - b.d / 2, w: b.w, h: b.d });
      for (const r of relics) {
        const q = RELICS[r.id]!, dx = c.x - q.x, dy = c.y - q.z, d = Math.hypot(dx, dy) || 1;
        if (d < 1) { c.x = q.x + dx / d; c.y = q.z + dy / d; }
        // Anything on the floor goes back where it belongs.
        if (!r.gone && !r.home && !r.by && Math.hypot(c.x - r.x, c.y - r.z) < 1.15) { ctx.emit('back', { id: r.id, x: r.x, z: r.z }); r.x = q.x; r.z = q.z; r.tp++; r.home = true; r.prog = 0; ctx.sfx('pickup', { pan: q.x / 16 }); ctx.buzz(man.id, 'tick'); }
      }
      man.x = c.x; man.z = c.y;
    }

    /** 0 = in the dark, 1 = in the torch light, 2 = in the bright beam. */
    function light(g: Ghost): 0 | 1 | 2 {
      const dx = g.x - man.x, dz = g.z - man.z, d = Math.hypot(dx, dz), far = man.beam ? LONG : man.flat ? 2.5 : SHORT;
      if (d > far + 0.35 || man.dazed) return 0;
      if (d > 0.9 && Math.abs(wrapAngle(Math.atan2(dx, dz) - man.dir)) > CONE + 0.35 / Math.max(1, d)) return 0;
      return sees(man.x, man.z, g.x, g.z) ? (man.beam ? 2 : 1) : 0;
    }

    function drift(g: Ghost, dt: number) {
      const u = souls.get(g.id)!, pad = ctx.pad(g.id);
      u.boo -= dt; u.reveal -= dt;
      if (g.out) {
        if (pad.aDown && u.boo <= 0) { const r = ctx.rng.pick(relics.filter((q) => !q.gone)); u.boo = KNOCK_CD; r.knock = 1; ctx.emit('knock', { id: r.id }); ctx.sfx('wood', { rate: 0.7, pan: r.x / 16 }); tell(g); }
        return;
      }
      const s = stick(pad), beam = light(g), held = relics[g.has];
      const v = (held ? LADEN : FLOAT * (inWall(g.x, g.z, 0.1) ? BRICK : 1)) * s.m * (beam === 2 ? 0.68 : 1);
      const c = { x: clamp(g.x + (s.x / (s.m || 1)) * v * dt, -W + 0.6, W - 0.6), y: clamp(g.z + (s.y / (s.m || 1)) * v * dt, -D + 0.6, D - 0.6) };
      if (held) for (const b of INSIDE) pushCircleFromBox(c, 0.45, { x: b.x - b.w / 2, y: b.z - b.d / 2, w: b.w, h: b.d });
      g.x = c.x; g.z = c.y;
      if (s.m > 0.05) g.dir += wrapAngle(Math.atan2(s.x, s.y) - g.dir) * Math.min(1, 12 * dt);
      // How much of it can be seen: light, a scare, a full pair of hands, or simply rushing about.
      const show = beam || u.reveal > 0 ? 1 : held ? 0.3 : clamp((v / FLOAT - 0.35) * 0.32, 0, 0.2);
      g.lit += (show - g.lit) * Math.min(1, (show > g.lit ? 16 : 3.2) * dt);
      const was = g.burn; g.burn = beam === 2 && ctx.time > 1;
      u.grip = g.burn ? u.grip + dt : 0;
      if (g.burn) {
        const loss = Math.min(g.essence, BURN[n]! * dt); g.essence -= loss; burned += loss;
        if (!was) { ctx.sfx('burn', { pan: g.x / 16, vol: 0.7 }); ctx.buzz(g.id, 'hit'); }
        if (ctx.time - lastHiss > 0.5) { lastHiss = ctx.time; ctx.sfx('ghost', { rate: 1.5, vol: 0.4, pan: g.x / 16 }); }
        if (held && u.grip > GRIP) drop(g);
        if (g.essence <= 0.01) { drop(g); g.essence = 0; g.out = true; g.burn = false; g.haunt = -1; u.boo = 1; u.burnt++; u.back = ctx.time + AWAY; ctx.after(AWAY, () => { if (g.out && ctx.time >= u.back - 0.05) wake(g); }); ctx.emit('gone', { id: g.id, x: g.x, z: g.z }); ctx.sfx('ghost', { rate: 0.7 }); ctx.sfx('pop'); ctx.buzz(g.id, 'lose'); ctx.control(g.id, spec(g)); hud(); if (!alive().length) { if (state.witching) end(true); else ctx.after(1.1, strike); } return; }
      }
      // The phone thumps like a heart when he is close.
      const d = Math.hypot(g.x - man.x, g.z - man.z), near = d < (u.near ? 6.2 : 5);
      if (near !== u.near) { u.near = near; tell(g); }
      u.tick -= dt; if (d < 5 && u.tick <= 0) { u.tick = 0.3 + d * 0.14; ctx.buzz(g.id, 'tick'); }
      if (pad.aDown && u.boo <= 0) {
        const hit = d < BOO_REACH && daze < -WARY; u.boo = hit ? BOO_CD : MISS_CD; u.reveal = hit ? 0.9 : 0.6;
        ctx.emit('boo', { id: g.id, hit }); ctx.sfx(hit ? 'boo' : 'whisper', { pan: g.x / 16 }); tell(g);
        if (hit) { u.booed++; daze = DAZE; ctx.buzz(man.id, 'hit'); ctx.sfx('gasp'); }
      }
      const room = roomOf(g.x, g.z); if (room !== u.room) { u.room = room; tell(g); }
      if (g.has >= 0) {
        const r = relics[g.has]!; r.x = g.x; r.z = g.z;
        const way = EXITS.findIndex((e, i) => i !== state.slam && Math.hypot(g.x - e.x, g.z - e.z) < 1.5);
        if (way >= 0) {
          // The door slams behind it, and the one that was shut swings open again.
          state.slam = way; ctx.emit('slam', { way }); ctx.after(0.25, () => ctx.sfx('wood', { rate: 0.6, vol: 1, pan: EXITS[way]!.x / 16 }));
          r.gone = true; r.by = null; g.has = -1; u.carried++; u.reveal = 0.8;
          ctx.emit('stolen', { id: r.id, by: g.id, left: left(), x: g.x, z: g.z }); ctx.sfx('steal', { pan: g.x / 16 }); ctx.sfx('sparkle'); ctx.buzz(g.id, 'win'); ctx.buzz(man.id, 'lose'); tell(g); hud();
          const next = order.find((id) => relics[id]!.shut); if (next !== undefined && !relics.some((q) => !q.gone && !q.shut)) ctx.after(2.6, () => unveil(next));
          if (!left()) end(false); else if (left() === 1) ctx.banner('One left!', { color: '#ffd98f', sec: 1.3 });
        }
      }
    }

    function haunt(dt: number) {
      for (const g of ghosts) g.haunt = -1;
      for (const r of relics) {
        r.knock = Math.max(0, r.knock - dt * 0.7);
        if (r.gone || r.by || r.shut) continue;
        const by = ghosts.filter((g) => !g.out && !g.burn && g.has < 0 && Math.hypot(g.x - r.x, g.z - r.z) < NEAR);
        for (const g of by) g.haunt = r.id;
        if (!by.length) { r.prog = Math.max(0, r.prog - dt * 0.25); continue; }
        if (r.prog === 0) ctx.sfx('whisper', { pan: r.x / 16, vol: 0.5 });
        const add = (dt / (r.home ? LIFT[n]! : REGRAB)) * (1 + (by.length - 1) * 0.35) * (state.witching ? 1.3 : 1);
        r.prog = Math.min(1, r.prog + add);
        for (const g of by) souls.get(g.id)!.lifts += add / by.length;
        if (r.prog < 1) continue;
        const g = by.reduce((a, b) => (Math.hypot(a.x - r.x, a.z - r.z) <= Math.hypot(b.x - r.x, b.z - r.z) ? a : b));
        const first = r.home; g.has = r.id; g.haunt = -1; r.by = g.id; r.home = false; r.x = g.x; r.z = g.z; souls.get(g.id)!.think = 0;
        ctx.emit('lift', { id: r.id, by: g.id, first }); ctx.sfx('whoosh', { pan: r.x / 16, rate: 0.8 }); ctx.buzz(g.id, 'win'); tell(g);
      }
      if ((hum -= dt) <= 0) { hum = 0.25; hud(); }
    }

    return {
      state,
      tick(dt) {
        if (ctx.finished) return;
        patrol(dt);
        for (const g of ghosts) { drift(g, dt); if (ctx.finished) return; }
        haunt(dt);
        if (ctx.time >= LIMIT) end(true);
      },
      bot(pid, pad, dt) {
        pad.x = 0; pad.y = 0;
        if (pid === man.id) watch(pad, dt, ctx.skill(pid)); else spook(ghosts.find((q) => q.id === pid)!, pad, dt, ctx.skill(pid));
      },
      timeout: () => ({ winner: 0, scores: { [man.id]: burned } }),
    };

    function steer(pad: BotPad, from: { x: number; z: number }, x: number, z: number, speed: number) {
      const dx = x - from.x, dz = z - from.z, d = Math.hypot(dx, dz); if (d < 0.25) return;
      const k = Math.min(speed, d / 0.7); pad.x = (dx / d) * k; pad.y = (dz / d) * k;
    }

    function spook(g: Ghost, pad: BotPad, dt: number, skill: number) {
      const u = souls.get(g.id)!;
      if (g.out) { if (u.boo <= 0 && ctx.rng.chance(0.7 * dt)) pad.tapA(); return; }
      const d = Math.hypot(g.x - man.x, g.z - man.z), facing = Math.abs(wrapAngle(Math.atan2(g.x - man.x, g.z - man.z) - man.dir));
      const friend = relics.some((r) => r.by && r.by !== g.id);
      if (u.boo <= 0 && daze < -WARY && d < BOO_REACH - 0.3 && ctx.rng.chance((g.burn || g.has >= 0 ? 6 : friend ? 3 : 1) * (0.4 + skill) * dt)) pad.tapA();
      u.think -= dt; u.rush -= dt; if (g.has >= 0) u.rush = 0;
      if (u.think <= 0) {
        u.think = 0.16 + ctx.rng.range(0, 0.16) + (1 - skill) * 0.12;
        const danger = g.burn || (d < 5.2 * u.nerve && facing < 1.15 && sees(man.x, man.z, g.x, g.z)) || d < 2.6;
        if (g.has >= 0) {
          // Hands full: the way out that is short and that he is not standing in.
          const cost = (i: number) => { const e = EXITS[i]!; return (i === state.slam ? 99 : 0) + Math.hypot(e.x - g.x, e.z - g.z) + Math.max(0, 9 - Math.hypot(e.x - man.x, e.z - man.z)) * (0.5 + skill * 1.4) - (i === u.exit ? 2.5 : 0); };
          u.exit = [0, 1, 2].reduce((a, b) => (cost(b) < cost(a) ? b : a));
          const e = EXITS[u.exit]!, p = route(g.x, g.z, clamp(e.x, -W + 0.6, W - 0.6), clamp(e.z, -D + 0.6, D - 0.6));
          u.gx = p.x; u.gz = p.z; u.pace = 1; u.think = 0.12;
        } else if (danger && (u.rush <= 0 || g.essence < 25) && ctx.rng.chance(0.55 + skill * 0.5)) {
          // Out of the light: sideways and away, through a wall if there is one.
          const away = Math.atan2(g.x - man.x, g.z - man.z), side = Math.sign(wrapAngle(away - man.dir)) || 1, a = away + side * (g.burn ? 1.05 : 0.6);
          let gx = g.x + Math.sin(a) * 6, gz = g.z + Math.cos(a) * 6;
          if (Math.abs(gx) > W - 0.6) gx = g.x - Math.sign(gx) * 1.5;
          if (Math.abs(gz) > D - 0.6) gz = g.z - Math.sign(gz) * 4;
          u.gx = clamp(gx, -W + 1, W - 1); u.gz = clamp(gz, -D + 1, D - 1); u.pace = 1; u.target = -1; u.think = 0.3;
        } else {
          const cur = relics[u.target];
          if (!cur || cur.gone || cur.by || ctx.rng.chance(0.04)) {
            u.target = -1; let bs = 1e9;
            for (const r of relics) {
              if (r.gone || r.by || r.shut) continue;
              const guard = Math.hypot(r.x - man.x, r.z - man.z), mates = ghosts.filter((o) => o !== g && !o.out && souls.get(o.id)!.target === r.id).length;
              const score = Math.hypot(r.x - g.x, r.z - g.z) * 0.8 + Math.max(0, 8 - guard) * 1.5 * skill + mates * 2.2 - r.prog * 7 - (r.home ? 0 : 5) + ctx.rng.range(0, 4);
              if (score < bs) { bs = score; u.target = r.id; }
            }
          }
          const q = relics[u.target];
          if (q) {
            const a = Math.atan2(g.x - q.x, g.z - q.z), watched = u.rush <= 0 && Math.hypot(q.x - man.x, q.z - man.z) < 3.4 && d > 3, r = watched ? 6 : 1.2;
            // Nobody hovers in the next room for ever: at some point they all go in together.
            u.wait = watched ? u.wait + u.think : Math.max(0, u.wait - u.think * 0.5);
            if (u.wait > 2.6 * u.nerve) { u.wait = 0; for (const o of ghosts) if (!o.out && (o === g || ctx.rng.chance(0.6))) { souls.get(o.id)!.rush = 3.2; souls.get(o.id)!.target = q.id; } }
            u.gx = clamp(q.x + Math.sin(a) * r, -W + 1, W - 1); u.gz = clamp(q.z + Math.cos(a) * r, -D + 1, D - 1);
          } else {
            // Everything is in somebody's hands: get in the watchman's way.
            u.gx = man.x + Math.sin(man.dir + 2.4) * 2.4; u.gz = man.z + Math.cos(man.dir + 2.4) * 2.4;
          }
          u.pace = d < 8 ? 0.55 + (1 - skill) * 0.4 : 1;
        }
      }
      steer(pad, g, u.gx, u.gz, u.pace);
    }

    /** Follows floating heirlooms and glimpses, tidies up what was dropped, and tours the rooms otherwise. */
    function watch(pad: BotPad, dt: number, skill: number) {
      mind.think -= dt; mind.hold -= dt; mind.seen -= dt;
      if (mind.think <= 0) {
        mind.think = 0.12 + (1 - skill) * 0.34;
        let prey: Ghost | null = null, bs = 1e9;
        for (const g of alive()) {
          const d = Math.hypot(g.x - man.x, g.z - man.z), telling = g.has >= 0 || (g.haunt >= 0 && relics[g.haunt]!.prog > 0.45 - skill * 0.4) || (g.lit > 0.12 && d < 6 && ctx.rng.chance(0.1 + skill * 0.65));
          if ((g.lit < 0.5 && !telling) || d > 10 || !sees(man.x, man.z, g.x, g.z)) continue;
          const score = d + g.essence * 0.03 - (g === mind.prey ? 2 : 0) - (g.has >= 0 ? 4 : 0); if (score < bs) { bs = score; prey = g; }
        }
        if (prey) { mind.prey = prey; mind.seen = 0.5; } else if (mind.seen <= 0) mind.prey = null;
        if (!mind.prey) {
          const far = (x: number, z: number) => Math.hypot(x - man.x, z - man.z);
          let goal = { x: RELICS[mind.tour]!.x, z: RELICS[mind.tour]!.z }, w = 0;
          for (const r of relics) {
            if (r.gone || r.shut) continue;
            const worth = r.by ? 3 : !r.home ? 2.4 : r.prog > 0.1 ? 0.8 + r.prog : r.knock > 0.2 ? 0.7 : 0, v = worth ? worth * 10 - far(r.x, r.z) : 0;
            // Head for the door it is making for, not for where it is now.
            if (v > w) { w = v; const e = r.by ? EXITS.filter((_, i) => i !== state.slam).reduce((a, b) => (Math.hypot(a.x - r.x, a.z - r.z) < Math.hypot(b.x - r.x, b.z - r.z) ? a : b)) : r; goal = { x: r.x + (e.x - r.x) * 0.5 * skill, z: r.z + (e.z - r.z) * 0.5 * skill }; }
          }
          if (!w && (relics[mind.tour]!.gone || far(goal.x, goal.z) < 3.4)) { const open = relics.filter((r) => !r.gone && !r.shut && r.id !== mind.tour); if (open.length) mind.tour = ctx.rng.pick(open).id; }
          // Standing guard gets dull after a while.
          mind.bored = !w && far(goal.x, goal.z) < 3.4 ? mind.bored + mind.think : Math.max(0, mind.bored - mind.think * 0.6);
          if (mind.bored > 2.2 && !w) { mind.stroll = 2.4; mind.bored = 0; }
          mind.stroll -= mind.think; if (mind.stroll > 0 && !w) goal = { x: goal.x > 0 ? -2 : 2, z: 0 };
          const p = route(man.x, man.z, goal.x, goal.z); mind.gx = p.x; mind.gz = p.z;
        }
      }
      const p = mind.prey;
      if (p && !p.out) {
        const d = Math.hypot(p.x - man.x, p.z - man.z), err = Math.abs(wrapAngle(Math.atan2(p.x - man.x, p.z - man.z) - man.dir)), wob = ctx.rng.gauss() * 0.5 * (1 - skill);
        steer(pad, man, p.x + wob, p.z + wob, d < 1.8 ? 0.25 : 1);
        if (err < CONE * 1.25 && d < LONG && !man.flat && (man.battery > 30 || man.beam)) mind.hold = Math.max(mind.hold, 0.25);
      } else steer(pad, man, mind.gx, mind.gz, 1);
      pad.a = mind.hold > 0;
    }
  },
});
