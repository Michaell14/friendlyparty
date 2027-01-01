import { approach, clamp, clamp01, damp, dampAngle, separateCircles, stick } from '@/shared/math';
import { defineLogic, type Pid } from '@/shared/types';

/** Radius of the dish in metres; everything on it is measured on its flat plan. */
export const R = 6.4;
/** How far the beam may be off: a clear picture inside NEAR, nothing but static outside FAR (shares of the radius). */
export const NEAR = 0.22, FAR = 0.68;
export const GOAL = 60, SHOWS = 3;
/** Seconds on the air, and how much of the signal each broadcast is worth. */
export const AIR = [17, 19, 22] as const, WORTH = [0.27, 0.32, 0.41] as const;
/** The last stretch of the last show counts double: nobody has lost before the end. */
export const DOUBLE = 8;
export const LEAD = 3.6, BREAK = 3.4, FALL = 1.5, BACK = 3, LANDS = 1.3, TEETER = 0.6, GUST = 1.3, BLOW = 1.7;
/** The ring grows with the crew, and so does the elbow room in it: a crowd stands in it side by side instead of in a pile. */
export const ringOf = (n: number) => (n > 6 ? 3 : n > 4 ? 2.55 : 2.05);
const elbow = (n: number) => (n > 6 ? 0.84 : n > 4 ? 0.74 : 0.62);
const SPEED = [0.18, 0.27, 0.6] as const, RUN = 5.6, CREW = 1.12, REACH = 2.3, COOL = 0.42, SORE = 1.4;

export interface Crew { id: Pid; x: number; z: number; f: number; st: 'on' | 'fall' | 'up'; at: number; tp: number; go: number; tee: number; shove: number; hit: number; help: boolean }
export interface Bird { id: number; x: number; z: number; big: boolean; hp: number; st: 'land' | 'sit' | 'off'; at: number; hit: number }
export interface Goat { x: number; z: number; f: number; st: 'climb' | 'walk' | 'aim' | 'ram' | 'off'; at: number; hp: number; hit: number }
export interface State {
  now: { st: 'lead' | 'air' | 'break' | 'over'; at: number; no: number };
  /** Where the dish leans, as a share of the radius. */
  lean: { x: number; z: number };
  sat: { x: number; z: number; tx: number; tz: number };
  /** Sharpness of the picture right now, 0..1. */
  pic: number;
  /** Percent of the whole evening received so far. */
  signal: number;
  crew: Crew[];
  birds: Bird[];
  goat: Goat | null;
  gust: { at: number; x: number; z: number } | null;
  cast: Pid[];
  /** The signal is worth twice as much right now. */
  twice: boolean;
  /** The latest news for the crew: when it went up, and for how long. */
  news: { at: number; sec: number; text: string; sub: string } | null;
  won: boolean | null;
  best: Pid | null;
}
interface Mind { vx: number; vz: number; cool: number; use: number; birds: number; hits: number; falls: number; rim: number; think: number; gx: number; gz: number; job: number; off: number; ox: number; oz: number; tap: number; /** who shoved this computer player last */ grudge: Pid | null }

export default defineLogic<State>({
  create(ctx) {
    const { rng, ids } = ctx, n = ids.length, r2 = (v: number) => Math.round(v * 100) / 100;
    ctx.control('all', { kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'SHOVE', color: '#ef6a3a' }] });
    const state: State = {
      now: { st: 'lead', at: 0, no: 0 }, lean: { x: 0, z: 0 }, sat: { x: 0, z: 0, tx: 0, tz: 0 }, pic: 0, signal: 0,
      crew: ids.map((id, i) => { const a = (i / n) * Math.PI * 2 + 0.5; return { id, x: r2(Math.cos(a) * 4), z: r2(Math.sin(a) * 3.3), f: 0, st: 'on', at: 0, tp: 0, go: 0, tee: 0, shove: 0, hit: -9, help: false }; }),
      birds: [], goat: null, gust: null, cast: rng.shuffle(ids), twice: false, news: null, won: null, best: null,
    };
    const minds = new Map<Pid, Mind>(ids.map((id) => [id, { vx: 0, vz: 0, cool: 0, use: 0, birds: 0, hits: 0, falls: 0, rim: 0, think: 0, gx: 0, gz: 0, job: -1, off: 0, ox: 0, oz: 0, tap: 0, grudge: null }]));
    const mind = (id: Pid) => minds.get(id)!;
    /** Many computer players would even out each other's mistakes: they get to make bigger ones. */
    const crowd = (n / 6) ** 1.3, BODY = elbow(n), INSIDE = (ringOf(n) * 1.06) / R;
    const now = () => ctx.time;
    /** Where the satellite was in the last second and a bit, ten times a second. */
    const past: { x: number; z: number }[] = [];
    let lvx = 0, lvz = 0, svx = 0, svz = 0, route: { x: number; z: number; stay: number }[] = [], stay = 0, got = 0, birdNo = 0, sip = 0, whole = 0, said = false, plan: { at: number; what: 'bird' | 'big' | 'gust' | 'goat' }[] = [];

    /* ------------------------------------------------------------ the sky */
    function routeFor(no: number) {
      // A crowd needs room at the rim: the more people, the further in the satellite stays.
      const out: typeof route = [], room = n > 6 ? 0.96 : 1; let side = rng.sign(), up = rng.sign();
      for (let i = 0; i < 14; i++) {
        const far = no === 0 ? rng.range(0.4, 0.6) : no === 1 ? rng.range(0.45, 0.68) : rng.range(0.52, 0.66);
        out.push({ x: side * far * room, z: up * rng.range(0.08, no === 1 ? 0.5 : 0.34), stay: no === 2 ? rng.range(1.5, 2) : no === 1 ? 0.3 : 0.7 });
        side = -side as 1 | -1; if (no !== 1 || rng.chance(0.6)) up = -up as 1 | -1;
      }
      return out;
    }
    function steer(dt: number) {
      const q = route[0]!, dx = q.x - state.sat.x, dz = q.z - state.sat.z, d = Math.hypot(dx, dz), v = SPEED[state.now.no]!;
      if (d < 0.05) { stay += dt; if (stay > q.stay) { route.shift(); stay = 0; state.sat.tx = r2(route[0]!.x); state.sat.tz = r2(route[0]!.z); if (state.now.no === 2) ctx.sfx('teleport', { vol: 0.28, rate: 1.3 }); } }
      const want = d < 0.05 ? 0 : Math.min(v, d * 4);
      svx = damp(svx, d > 1e-4 ? (dx / d) * want : 0, 5, dt); svz = damp(svz, d > 1e-4 ? (dz / d) * want : 0, 5, dt);
      state.sat.x += svx * dt; state.sat.z += svz * dt;
    }

    /* ------------------------------------------------------------ programme */
    function lead(no: number) {
      state.now = { st: no ? 'break' : 'lead', at: now(), no };
      route = routeFor(no); stay = 0; svx = svz = 0;
      state.sat = { x: r2(route[0]!.x * 0.35), z: r2(route[0]!.z * 0.35), tx: r2(route[0]!.x), tz: r2(route[0]!.z) };
      const t = AIR[no]!, more = n > 5;
      plan = no === 0 ? [{ at: 5.5, what: 'bird' }, { at: 11, what: 'bird' }]
        : no === 1 ? [{ at: 2.5, what: 'bird' }, { at: 6.5, what: 'gust' }, { at: 9.5, what: 'bird' }, ...(more ? [{ at: 10.4, what: 'bird' } as const] : []), { at: 14, what: 'big' }]
          : [{ at: 1.5, what: 'bird' }, { at: 5, what: 'goat' }, { at: 9, what: 'bird' }, { at: 10.8, what: 'gust' }, { at: 15, what: 'bird' }, ...(more ? [{ at: 15.6, what: 'bird' } as const] : []), { at: t - 4.5, what: 'big' }];
      ctx.hud({ label: `Show ${no + 1}/${SHOWS}`, timer: null });
      // The title first, then what is new. The first call waits until everybody has found themselves.
      ctx.after(no ? 1.4 : LEAD + 0.05, () => call(['On the air!', 'Faster satellite!', 'It zigzags!'][no]!, ['Fill the ring', 'Keep up with it', 'This show counts most'][no]!, no ? 2 : 3));
      if (no) ctx.sfx('channel_flip');
    }
    /** Everything there is to say goes on the big screen behind the dish: nothing covers the people on it. */
    const call = (text: string, sub: string, sec: number) => { state.news = { at: now(), sec, text, sub }; };
    function opposite(near = 0) {
      // Trouble prefers the side nobody is on.
      const { x, z } = state.sat, d = Math.hypot(x, z) || 1, a = Math.atan2(-z / d, -x / d) + rng.range(-1.1, 1.1) + near;
      // Not right in front of the camera, or it would sit on everybody's view.
      const p = { x: Math.cos(a), z: Math.sin(a) }; if (p.z > 0.72) { p.x = Math.sign(p.x || 1) * 0.69; p.z = 0.72; }
      return p;
    }
    function bird(big: boolean) {
      let p = opposite();
      for (let i = 0; i < 6 && state.birds.some((b) => b.st !== 'off' && Math.hypot(b.x - p.x * R * 0.88, b.z - p.z * R * 0.88) < 2.4); i++) p = opposite(rng.range(-1, 1));
      state.birds.push({ id: ++birdNo, x: r2(p.x * R * 0.88), z: r2(p.z * R * 0.88), big, hp: (big ? 4 : 2) + (n > 5 ? 1 : 0), st: 'land', at: now(), hit: -9 });
      ctx.sfx('flap', { vol: big ? 0.8 : 0.5, rate: big ? 0.6 : 0.9 });
    }
    function unload(b: Bird, by: Crew | null) {
      b.st = 'off'; b.at = now(); ctx.sfx('flap', { vol: 0.7 }); ctx.sfx('duck', { vol: 0.6, rate: b.big ? 0.6 : 0.85 });
      if (by) { mind(by.id).birds++; award(by, b.big ? 5 : 3); ctx.buzz(by.id, 'hit'); }
      ctx.emit('off', { x: b.x, z: b.z, by: by?.id ?? null, big: b.big });
      ctx.after(1.6, () => { state.birds = state.birds.filter((q) => q !== b); });
    }
    function award(c: Crew, k: number) { mind(c.id).use += k; }

    /* ------------------------------------------------------------ people */
    function drop(c: Crew) {
      const d = Math.hypot(c.x, c.z) || 1, m = mind(c.id);
      c.st = 'fall'; c.at = now(); c.tp++; c.help = false; c.tee = 0; c.go = 0; m.falls++; m.rim = 0; m.vx = m.vz = 0;
      c.x = (c.x / d) * (R + 0.3); c.z = (c.z / d) * (R + 0.3);
      ctx.sfx('fall_scream', { vol: 0.5, rate: rng.range(0.9, 1.2) }); ctx.buzz(c.id, 'lose'); ctx.emit('fall', { id: c.id, x: c.x, z: c.z });
      const back = () => {
        const a = rng.range(0, Math.PI * 2);
        c.st = 'up'; c.at = now(); c.tp++; c.x = Math.cos(a) * 1.3; c.z = Math.sin(a) * 1.3; c.f = 0; ctx.sfx('respawn', { vol: 0.5 }); ctx.buzz(c.id, 'tick');
        ctx.after(0.45, () => { if (c.st === 'up') c.st = 'on'; });
      };
      ctx.after(BACK - 0.45, back);
    }
    function push(c: Crew, x: number, z: number, k: number) { const d = Math.hypot(x, z) || 1, m = mind(c.id); m.vx += (x / d) * k; m.vz += (z / d) * k; }
    function shove(c: Crew) {
      const m = mind(c.id); if (m.cool > 0 || c.st !== 'on') return;
      m.cool = COOL; c.shove++; ctx.sfx('swing', { vol: 0.35, rate: rng.range(0.95, 1.1) });
      let best: { d: number; x: number; z: number; hit: () => void } | null = null;
      const look = (x: number, z: number, more: number, hit: () => void) => { const d = Math.hypot(x - c.x, z - c.z) - more; if (d < REACH && (!best || d < best.d)) best = { d, x, z, hit }; };
      for (const b of state.birds) if (b.st === 'sit') look(b.x, b.z, b.big ? 0.5 : 0.15, () => {
        b.hp--; b.hit = now(); m.hits++; award(c, 1); ctx.sfx('hit_soft', { vol: 0.8, rate: b.big ? 0.75 : 1 }); ctx.buzz(c.id, 'tick');
        const d = Math.hypot(b.x, b.z) || 1; b.x = r2(b.x + (b.x / d) * 0.16); b.z = r2(b.z + (b.z / d) * 0.16);
        ctx.emit('bonk', { x: b.x, z: b.z }); if (b.hp <= 0) unload(b, c); else ctx.sfx('duck', { vol: 0.35, rate: 1.2 });
      });
      const g = state.goat;
      if (g && g.st !== 'off' && g.st !== 'climb') look(g.x, g.z, 0.45, () => {
        g.hp--; g.hit = now(); m.hits++; award(c, 1); ctx.sfx('bonk', { vol: 0.8 }); ctx.buzz(c.id, 'tick'); ctx.emit('bonk', { x: g.x, z: g.z });
        const d = Math.hypot(g.x - c.x, g.z - c.z) || 1; g.x += ((g.x - c.x) / d) * 0.5; g.z += ((g.z - c.z) / d) * 0.5;
        if (g.st === 'aim') { g.st = 'walk'; g.at = now(); }
        if (g.hp <= 0) goatOff(c);
      });
      // Nothing to shove but friends? Then a friend it is. It costs the picture and pays nothing.
      if (!best) for (const o of state.crew) if (o !== c && o.st === 'on' && now() - o.hit > SORE) look(o.x, o.z, -0.75, () => {
        o.hit = now(); m.cool = COOL * 1.6; push(o, o.x - c.x, o.z - c.z, 6); mind(o.id).grudge = c.id; mind(o.id).tap = rng.range(0.5, 0.9);
        ctx.sfx('boing', { vol: 0.5, rate: rng.range(0.9, 1.1) }); ctx.buzz(o.id, 'hit'); ctx.emit('nudge', { id: o.id, by: c.id });
      });
      const hit = best as { x: number; z: number; hit: () => void } | null;
      if (hit) { c.f = Math.atan2(hit.x - c.x, hit.z - c.z); hit.hit(); }
    }
    function goatOff(by: Crew | null) {
      const g = state.goat!; g.st = 'off'; g.at = now(); ctx.sfx('sheep', { vol: 0.8, rate: 0.8 });
      if (by) { award(by, 5); mind(by.id).birds++; }
      ctx.emit('goat', { x: g.x, z: g.z, by: by?.id ?? null }); ctx.after(1.8, () => { state.goat = null; });
    }
    function goatTick(g: Goat, dt: number) {
      const t = now() - g.at;
      if (g.st === 'climb') { if (t > 1.2) { g.st = 'walk'; g.at = now(); } return; }
      if (g.st === 'off') return;
      const on = state.crew.filter((c) => c.st === 'on'), near = on.sort((a, b) => Math.hypot(a.x - g.x, a.z - g.z) - Math.hypot(b.x - g.x, b.z - g.z))[0];
      if (g.st === 'walk') {
        const d0 = Math.hypot(state.sat.x, state.sat.z) || 1, gx = (-state.sat.x / d0) * R * 0.66, gz = (-state.sat.z / d0) * R * 0.66, dx = gx - g.x, dz = gz - g.z, d = Math.hypot(dx, dz);
        if (d > 0.3) { g.x += (dx / d) * 1.9 * dt; g.z += (dz / d) * 1.9 * dt; g.f = dampAngle(g.f, Math.atan2(dx, dz), 6, dt); } else if (near) g.f = dampAngle(g.f, Math.atan2(near.x - g.x, near.z - g.z), 4, dt);
        if (t > 1.9 && near && Math.hypot(near.x - g.x, near.z - g.z) < 3.6) { g.st = 'aim'; g.at = now(); ctx.sfx('sheep', { vol: 0.6 }); }
      } else if (g.st === 'aim') {
        if (near && t < 0.6) g.f = dampAngle(g.f, Math.atan2(near.x - g.x, near.z - g.z), 9, dt);
        if (t > 0.85) { g.st = 'ram'; g.at = now(); ctx.sfx('dash', { vol: 0.6 }); }
      } else {
        g.x += Math.sin(g.f) * 8.5 * dt; g.z += Math.cos(g.f) * 8.5 * dt;
        for (const c of on) if (now() - c.hit > 0.8 && Math.hypot(c.x - g.x, c.z - g.z) < 1.35) { c.hit = now(); push(c, c.x - g.x + Math.sin(g.f), c.z - g.z + Math.cos(g.f), 9); ctx.sfx('hit_hard', { vol: 0.6 }); ctx.buzz(c.id, 'hit'); ctx.emit('ram', { id: c.id }); }
        const d = Math.hypot(g.x, g.z); if (t > 0.5 || d > R * 0.82) { const k = Math.min(1, (R * 0.82) / d); g.x *= k; g.z *= k; g.st = 'walk'; g.at = now(); }
      }
      const d = Math.hypot(g.x, g.z); if (d > R * 0.9) { g.x *= (R * 0.9) / d; g.z *= (R * 0.9) / d; }
    }
    function walk(c: Crew, dt: number) {
      const m = mind(c.id); m.cool -= dt;
      if (c.st !== 'on') return;
      const s = state.now.st === 'over' ? { x: 0, y: 0, m: 0 } : stick(ctx.pad(c.id)), stun = now() - c.hit < 0.35;
      if (!stun) { m.vx = damp(m.vx, s.x * RUN, 9, dt); m.vz = damp(m.vz, s.y * RUN, 9, dt); } else { m.vx = damp(m.vx, 0, 3, dt); m.vz = damp(m.vz, 0, 3, dt); }
      // Downhill is easy, uphill is work; past a certain angle shoes give up.
      const steep = Math.hypot(state.lean.x, state.lean.z), slip = steep < 1e-3 || state.now.st === 'over' ? 0 : Math.max(0, steep - 0.3) * 8 / steep;
      let x = m.vx + state.lean.x * slip, z = m.vz + state.lean.z * slip;
      const g = state.gust; if (g) { const t = now() - g.at - GUST; if (t > 0 && t < BLOW) { const k = 3.8 * Math.sin((t / BLOW) * Math.PI); x += g.x * k; z += g.z * k; } }
      c.x += x * dt; c.z += z * dt;
      c.go = r2(Math.hypot(m.vx, m.vz) / RUN);
      if (s.m > 0.1 && !stun) c.f = dampAngle(c.f, Math.atan2(s.x, s.y), 14, dt);
      const d = Math.hypot(c.x, c.z), edge = R - 0.42;
      if (d > edge) {
        const out = (x * c.x + z * c.z) / d, slide = (state.lean.x * slip * c.x + state.lean.z * slip * c.z) / d;
        c.x *= edge / d; c.z *= edge / d;
        // Walking up to the rim is fine. Being pushed over it takes a moment of waving arms.
        m.rim = out > 0.7 && (slide > 0.45 || stun || g || Math.hypot(m.vx, m.vz) > RUN * 0.85) ? m.rim + dt * (stun ? 3 : slide > 1 ? 1.35 : 1) : Math.max(0, m.rim - dt * 2);
        if (m.rim > TEETER && state.now.st !== 'over') { drop(c); return; }
      } else m.rim = Math.max(0, m.rim - dt * 3);
      const tee = Math.round(clamp01(m.rim / TEETER) * 5) / 5; if (tee > 0 && c.tee === 0) { ctx.sfx('boing', { vol: 0.3, rate: 1.3 }); ctx.buzz(c.id, 'tick'); } c.tee = tee;
      if (ctx.pad(c.id).aDown) shove(c);
    }
    /** Weight of everything that is not a person, in the same shares as the lean. */
    function load() {
      let x = 0, z = 0;
      for (const b of state.birds) if (b.st === 'sit') { const w = (b.big ? 0.27 : 0.16) * 0.85; x += (b.x / R) * w; z += (b.z / R) * w; }
      const g = state.goat; if (g && g.st !== 'off' && g.st !== 'climb') { x += (g.x / R) * 0.24; z += (g.z / R) * 0.24; }
      return { x, z };
    }
    function balance(dt: number) {
      let { x, z } = load();
      // Whoever is on the ladder weighs nothing, and the others make up for it, up to a point.
      const on = state.crew.filter((c) => c.st === 'on').length, all = Math.max(on, n * 0.6);
      for (const c of state.crew) if (c.st === 'on') { x += ((c.x / R) * CREW) / all; z += ((c.z / R) * CREW) / all; }
      const g = state.gust; if (g) { const t = now() - g.at - GUST; if (t > 0 && t < BLOW) { const k = 0.14 * Math.sin((t / BLOW) * Math.PI); x += g.x * k; z += g.z * k; } }
      const d = Math.hypot(x, z); if (d > 1) { x /= d; z /= d; }
      if (state.now.st === 'over') x = z = 0; // somebody finally found the brake
      lvx += ((x - state.lean.x) * 22 - lvx * 6.2) * dt; lvz += ((z - state.lean.z) * 22 - lvz * 6.2) * dt;
      state.lean.x += lvx * dt; state.lean.z += lvz * dt;
    }

    /* ------------------------------------------------------------ signal */
    function receive(dt: number) {
      const no = state.now.no, off = Math.hypot(state.lean.x - state.sat.x, state.lean.z - state.sat.z), q = clamp01(1 - (off - NEAR) / (FAR - NEAR));
      state.pic = r2(approach(state.pic, q, dt * 3.5));
      // The double stretch takes its share from the same total, so a perfect evening is still 100 %.
      got += no === 2 ? (q * dt * WORTH[2] * (state.twice ? 2 : 1)) / (AIR[2] + DOUBLE) : (q * dt * WORTH[no]!) / AIR[no]!;
      const was = state.signal; state.signal = Math.floor(got * 1000) / 10;
      if (Math.floor(state.signal / 10) > Math.floor(was / 10) && state.signal < GOAL) ctx.sfx('score_tick', { vol: 0.5, rate: 0.8 + state.signal / 100 });
      if (!said && state.signal >= GOAL) { said = true; ctx.sfx('fanfare_small'); ctx.sfx('cheer', { vol: 0.7 }); call('We have a picture!', 'Keep it', 2.4); ctx.emit('goal'); ctx.buzz('all', 'win'); }
      const out = load(), cx = (state.sat.x - out.x) / CREW, cz = (state.sat.z - out.z) / CREW, m = Math.max(1, Math.hypot(cx, cz) / 0.85);
      for (const c of state.crew) { c.help = c.st === 'on' && Math.hypot(c.x / R - cx / m, c.z / R - cz / m) < INSIDE; if (c.help) mind(c.id).use += dt; }
    }
    const points = (id: Pid) => Math.round(mind(id).use);
    function end() {
      const won = state.signal >= GOAL;
      state.now = { st: 'over', at: now(), no: SHOWS - 1 }; state.gust = null; state.twice = false; ctx.hud({ timer: null, label: null });
      for (const c of state.crew) c.help = false;
      ctx.sfx('drumroll', { vol: 0.6 });
      ctx.after(1.5, () => {
        const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
        for (const id of ids) { const m = mind(id); scores[id] = Math.round(m.use * 100) / 100; display[id] = `${points(id)} points`; stats[id] = { hits: m.hits, falls: m.falls }; }
        state.won = won; state.pic = won ? 1 : 0; state.best = [...ids].sort((a, b) => mind(b).use - mind(a).use)[0]!;
        if (won) { for (const b of state.birds) if (b.st !== 'off') unload(b, null); if (state.goat && state.goat.st !== 'off') goatOff(null); ctx.sfx('tv_on'); ctx.sfx('fanfare_big', { vol: 0.8 }); ctx.sfx('cheer_big', { vol: 0.7 }); } else { ctx.sfx('tv_off'); ctx.sfx('fanfare_lose', { vol: 0.7 }); }
        ctx.finish({ success: won, scores, display, stats, unit: 'points' }, { outro: 5.2, banner: !won ? 'No picture tonight' : state.signal >= 75 ? 'Perfect reception!' : 'Clear enough!' });
      });
    }
    lead(0);

    return {
      state,
      tick(dt) {
        const st = state.now.st, t = now() - state.now.at, no = state.now.no;
        for (const c of state.crew) walk(c, dt);
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = state.crew[i]!, b = state.crew[j]!; if (a.st !== 'on' || b.st !== 'on') continue; const p = { x: a.x, y: a.z }, q = { x: b.x, y: b.z }; if (separateCircles(p, BODY, q, BODY)) { a.x = p.x; a.z = p.y; b.x = q.x; b.z = q.y; } }
        for (const b of state.birds) if (b.st === 'land' && now() - b.at > LANDS) { b.st = 'sit'; b.at = now(); ctx.sfx('thud', { vol: b.big ? 0.9 : 0.6, rate: b.big ? 0.7 : 1 }); ctx.emit('thud', { x: b.x, z: b.z, big: b.big }); }
        if (state.goat) goatTick(state.goat, dt);
        balance(dt);
        if (st === 'over') return;
        if (state.gust && now() - state.gust.at > GUST + BLOW) state.gust = null;
        if (st !== 'air') {
          state.pic = r2(approach(state.pic, 0, dt * 2));
          if (t > (no ? BREAK : LEAD)) { state.now = { st: 'air', at: now(), no }; ctx.sfx('tv_on', { vol: 0.7 }); }
          return;
        }
        steer(dt); receive(dt);
        if ((sip -= dt) <= 0) { sip = 0.1; past.push({ x: state.sat.x, z: state.sat.z }); if (past.length > 12) past.shift(); }
        while (plan[0] && t >= plan[0].at) {
          const { what } = plan.shift()!;
          if (what === 'bird' || what === 'big') bird(what === 'big');
          else if (what === 'gust') { const x = state.sat.x > 0 ? 1 : -1; state.gust = { at: now(), x, z: 0 }; ctx.sfx('whoosh_big', { vol: 0.8 }); call('Gust!', 'Lean against it', 2.2); } else {
            const p = opposite(); state.goat = { x: p.x * R * 0.86, z: p.z * R * 0.86, f: Math.atan2(-p.x, -p.z), st: 'climb', at: now(), hp: 3 + Math.ceil(n / 2), hit: -9 };
            ctx.sfx('sheep', { vol: 0.9, rate: 0.9 }); call('A goat!', 'SHOVE it off', 2.8);
          }
        }
        if (no === 2 && !state.twice && t >= AIR[2] - DOUBLE) { state.twice = true; call('Double signal!', 'To the end', 3); ctx.sfx('powerup', { vol: 0.8 }); ctx.buzz('all', 'hit'); ctx.emit('twice'); }
        const left = Math.ceil(AIR[no]! - t); if (left !== whole) { whole = left; ctx.hud({ timer: Math.max(0, left), scores: Object.fromEntries(ids.map((id) => [id, points(id)])) }); }
        if (t >= AIR[no]!) { if (no + 1 < SHOWS) lead(no + 1); else end(); }
      },
      bot(pid, pad, dt) {
        const c = state.crew.find((q) => q.id === pid)!, m = mind(pid), skill = ctx.skill(pid), d = Math.hypot(c.x, c.z);
        pad.a = false; pad.x = pad.y = 0;
        if (c.st !== 'on' || state.now.st === 'over' || now() < 1.9 + (1 - skill) * 1.2) return;
        m.think -= dt; m.tap -= dt;
        if (m.think <= 0) {
          m.think = rng.range(0.4, 0.75) + (1 - skill) * 0.5;
          m.ox = damp(m.ox, rng.gauss() * (0.7 + (1 - skill) * 1.1) * crowd, 2, 0.4); m.oz = damp(m.oz, rng.gauss() * (0.7 + (1 - skill) * 1.1) * crowd, 2, 0.4);
          // Now and then somebody looks at the view instead.
          m.off = m.off > 0 ? m.off - 1 : rng.chance((0.07 + (1 - skill) * 0.16) * crowd) ? rng.int(1, 3) : 0;
          const trouble = [...state.birds.filter((b) => b.st !== 'off' && (b.st === 'sit' || now() - b.at > 0.7)).map((b) => ({ id: b.id, x: b.x, z: b.z, hp: b.hp })), ...(state.goat && state.goat.st !== 'off' && state.goat.st !== 'climb' ? [{ id: 0, x: state.goat.x, z: state.goat.z, hp: state.goat.hp }] : [])];
          const mine = trouble.find((b) => b.id === m.job);
          if (!mine) {
            m.job = -1;
            for (const b of trouble) {
              const busy = state.crew.filter((q) => q.id !== pid && mind(q.id).job === b.id).length, rank = state.crew.filter((q) => q.st === 'on' && mind(q.id).job < 0).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z)).indexOf(c);
              if (busy < (b.hp > 3 && n > 4 ? 2 : 1) && rank >= 0 && rank < 2 && rng.chance(0.2 + skill * 0.4)) { m.job = b.id; break; }
            }
          }
          // People see things a moment after they happen.
          const sat = past[Math.max(0, past.length - 1 - Math.round((1 - skill) * 5 + 0.5))] ?? state.sat, err = { x: sat.x - state.lean.x, z: sat.z - state.lean.z }, k = 0.15 + skill * 0.4;
          if (m.off > 0) { m.gx = c.x * 0.8 + rng.gauss() * 0.8; m.gz = c.z * 0.8 + rng.gauss() * 0.8; } else { m.gx = (sat.x + svx * skill * 0.5 + err.x * k) * R + m.ox; m.gz = (sat.z + svz * skill * 0.5 + err.z * k) * R + m.oz; }
          const r = Math.hypot(m.gx, m.gz), lim = R * (0.95 - skill * 0.1); if (r > lim) { m.gx *= lim / r; m.gz *= lim / r; }
        }
        const job = m.job < 0 ? null : m.job === 0 ? state.goat : state.birds.find((b) => b.id === m.job);
        let gx = m.gx, gz = m.gz, stop = 0.35;
        if (job && job.st !== 'off') { gx = job.x * 0.84; gz = job.z * 0.84; stop = 0.5; if (job.st !== 'land' && Math.hypot(job.x - c.x, job.z - c.z) < REACH - 0.1 && m.tap <= 0) { pad.a = true; m.tap = rng.range(0.45, 0.75) - skill * 0.1; } }
        // Whoever shoves a computer player gets one back. Usually.
        if (m.grudge && m.tap <= 0) { const o = state.crew.find((q) => q.id === m.grudge)!; if (o.st === 'on' && !job && Math.hypot(o.x - c.x, o.z - c.z) < REACH - 0.9 && rng.chance(0.65)) pad.a = true; m.grudge = null; }
        if (c.tee > 0 && rng.chance(0.25 + skill * 0.45)) { gx = c.x * 0.4; gz = c.z * 0.4; } else if (d > R * 0.9 && skill > 0.5) { gx *= 0.8; gz *= 0.8; }
        const dx = gx - c.x, dz = gz - c.z, l = Math.hypot(dx, dz);
        if (l > stop) { const k = clamp(l / 1.2, 0.35, 1) / l; pad.x = dx * k; pad.y = dz * k; }
      },
      timeout() { const scores = Object.fromEntries(ids.map((id) => [id, points(id)])); return { success: state.signal >= GOAL, scores, unit: 'points' }; },
    };
  },
});
