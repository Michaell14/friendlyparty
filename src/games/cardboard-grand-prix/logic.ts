import { defineLogic, type ControllerSpec, type Pid } from '@/shared/types';
import { clamp, clamp01, stick, wrapAngle } from '@/shared/math';
import { bend, getTrack, gridAt, HALF, inGap, locate, PAD_HALF, PAD_LEN, place, RAMP, RAMP_H, REACH, TRACKS, type Spot } from './track';

export type Item = 'glue' | 'plane' | 'fan';
export interface Kart {
  id: Pid;
  x: number; y: number; z: number; yaw: number;
  /** go = racing, spin / glue / flat = in trouble, done = over the line */
  st: 'go' | 'spin' | 'glue' | 'flat' | 'done';
  /** 0 = no drift, 1..4 = drifting with boost level 0..3 stored */
  dr: number;
  /** 0 = no boost, 1 = boost, 2 = desk fan */
  bo: number;
  it: Item | '';
  /** Place, 1 = leading. */
  pl: number;
}
export interface Paw { x: number; z: number; /** 0..1 while the shadow grows, then 1 */ prog: number; down: boolean }
export interface State {
  track: number;
  karts: Kart[];
  /** One digit per item box: 1 = there. */
  boxes: string;
  glue: { id: number; x: number; z: number }[];
  planes: { id: number; x: number; y: number; z: number; yaw: number; to: Pid }[];
  paw: Paw | null;
}

export const KART_R = 1.12, GLUE_R = 1.15, PAW_R = 1.95;
const SPEED = 9.2, GRAVITY = 27;
const LEVELS = [0.75, 1.4, 2.1], BOOSTS = [0.55, 0.95, 1.45];
const STUN = { spin: 1.0, glue: 1.1, flat: 1.35 } as const;
/** A tap on DRIFT is also a little hop: this long off the table, and this long until the next one, so hammering does not help. */
const HOP = 0.38, HOP_WAIT = 0.9;
/** A paper plane waits this long for a hop that is still on its way from the phone. */
const GRACE = 0.13;
/** Boosts burn longer on the last lap. */
const LAST = 1.35;

interface Body {
  vx: number; vz: number; vy: number; av: number;
  /** Units driven since the start line; negative on the grid. */
  prog: number; side: number;
  air: boolean; trick: boolean;
  charge: number; boost: number; stun: number; safe: number; hop: number; hopIn: number; bump: number;
  got: number; doneAt: number; doneNo: number;
  hits: number; stunts: number; spins: number;
  /** bot */
  lane: number; laneIn: number; wob: number; useIn: number; trickAt: number; dodge: boolean | null; leap: number; drift: boolean;
}

const NAMES: Record<Item, string> = { glue: 'GLUE', plane: 'PLANE', fan: 'FAN' };
const pad = (it: Item | '', chased = false): ControllerSpec => ({ kind: 'pad', stick: true, ...(chased ? { note: 'Plane! Tap DRIFT to hop' } : null), buttons: [{ id: 'a', label: 'DRIFT', press: 'hold' }, it ? { id: 'b', label: NAMES[it] } : { id: 'b', label: 'ITEM', disabled: true }] });
export const nth = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;

export default defineLogic<State>({
  create(ctx) {
    const { rng } = ctx, n = ctx.players.length;
    const index = rng.int(0, TRACKS - 1), T = getTrack(index), L = T.len, goal = T.laps * L;
    const spot: Spot = { x: 0, z: 0, tx: 0, tz: 0 }, here = { at: 0, side: 0 };
    const grid = rng.shuffle(ctx.ids);

    const bodies = new Map<Pid, Body>();
    const karts: Kart[] = ctx.players.map((p) => {
      const slot = grid.indexOf(p.id), at = gridAt(slot), side = slot % 2 ? 1.1 : -1.1;
      place(T, at, side, spot);
      bodies.set(p.id, {
        vx: 0, vz: 0, vy: 0, av: 0, prog: at, side, air: false, trick: false, charge: 0, boost: 0, stun: 0, safe: 0, hop: 0, hopIn: 0, bump: 0, got: 0, doneAt: 0, doneNo: 0, hits: 0, stunts: 0, spins: 0,
        lane: side * 0.7, laneIn: 0, wob: rng.range(0, 9), useIn: 1, trickAt: 0, dodge: null, leap: 0, drift: false,
      });
      return { id: p.id, x: spot.x, y: 0, z: spot.z, yaw: Math.atan2(spot.tx, spot.tz), st: 'go', dr: 0, bo: 0, it: '', pl: slot + 1 };
    });
    const state: State = { track: index, karts, boxes: '1'.repeat(T.boxes.length), glue: [], planes: [], paw: null };
    const back = T.boxes.map(() => 0);
    const glueMeta = new Map<number, { by: Pid; born: number; left: number }>();
    const planeMeta = new Map<number, { by: Pid; born: number; near: boolean; at: number }>();
    let serial = 0, finished = 0, lapShown = 1, pawIn = 0, pawAt = 0, endAt = 0, lastDone = 0;
    let order = karts.slice();
    const kart = (id: Pid) => karts.find((k) => k.id === id)!;
    ctx.control('all', pad(''));

    const show = (k: Kart) => { if (k.st !== 'done') ctx.control(k.id, pad(k.it, state.planes.some((a) => a.to === k.id))); };

    const hud = () => ctx.hud({
      label: finished ? null : `Lap ${lapShown}/${T.laps}`,
      timer: finished && finished < karts.length && !ctx.finished ? Math.max(0, Math.ceil(endAt - ctx.time)) : null,
      scores: Object.fromEntries(karts.map((k) => [k.id, nth(k.pl)])),
    });

    function rank() {
      const key = (k: Kart) => { const b = bodies.get(k.id)!; return b.doneNo ? 1e6 - b.doneNo : b.prog; };
      order = karts.slice().sort((a, b) => key(b) - key(a));
      let changed = false;
      order.forEach((k, i) => { if (k.pl !== i + 1) { k.pl = i + 1; changed = true; } });
      if (changed) hud();
    }

    function stop(k: Kart, how: 'spin' | 'glue' | 'flat', by: Pid | null) {
      const b = bodies.get(k.id)!;
      if (b.safe > 0 || k.st !== 'go') return false;
      k.st = how; b.stun = STUN[how]; b.safe = STUN[how] + 1.1; b.boost = 0; b.charge = 0; k.dr = 0; k.bo = 0; b.spins++;
      if (by && by !== k.id) { bodies.get(by)!.hits++; ctx.buzz(by, 'win'); }
      ctx.buzz(k.id, 'hit');
      ctx.emit('hit', { id: k.id, how, by });
      return true;
    }

    function boost(k: Kart, sec: number, kind = 1) {
      const b = bodies.get(k.id)!;
      b.boost = Math.max(b.boost, sec * (lapShown >= T.laps ? LAST : 1)); k.bo = kind;
      ctx.emit('boost', { id: k.id, kind });
      ctx.sfx('boost', { vol: kind === 2 ? 0.8 : 0.1 + sec * 0.3, rate: kind === 2 ? 0.8 : 1 + sec * 0.15 });
    }

    /** Whoever drives closest in front, or the leader's victim one lap down. */
    function ahead(k: Kart): Kart | null {
      let best: Kart | null = null, bd = 1e9;
      const p = bodies.get(k.id)!.prog;
      for (const o of karts) {
        if (o === k || o.st === 'done') continue;
        const d = (((bodies.get(o.id)!.prog - p) % L) + L) % L;
        if (d < bd) { bd = d; best = o; }
      }
      return best;
    }

    function use(k: Kart) {
      const b = bodies.get(k.id)!, it = k.it;
      if (!it || k.st !== 'go') return;
      const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw);
      if (it === 'glue') {
        const id = ++serial, at = ((b.prog % L) + L) % L, J = T.jump;
        // On the wedge or in the air it lands on the road just before the take-off.
        if (J && at > J.ramp - 1 && at < J.to + 3.4) place(T, J.ramp - 1.7, b.side, spot); else { spot.x = k.x - fx * 2; spot.z = k.z - fz * 2; }
        state.glue = [...state.glue.slice(-7), { id, x: spot.x, z: spot.z }];
        glueMeta.set(id, { by: k.id, born: ctx.time, left: 1 });
        ctx.sfx('splat', { vol: 0.7 }); ctx.emit('glue', { id: k.id });
      } else if (it === 'plane') {
        const to = ahead(k);
        if (!to) return;
        const id = ++serial;
        state.planes = [...state.planes, { id, x: k.x + fx, y: 1.6, z: k.z + fz, yaw: k.yaw, to: to.id }];
        planeMeta.set(id, { by: k.id, born: ctx.time, near: false, at: 0 });
        bodies.get(to.id)!.dodge = null; show(to);
        ctx.sfx('throw'); ctx.emit('launch', { id: k.id }); ctx.buzz(to.id, [40, 60, 40]);
      } else boost(k, 1.75, 2);
      k.it = ''; b.got = 0;
      show(k);
    }

    function pick(k: Kart) {
      const b = bodies.get(k.id)!, r = n > 1 ? (k.pl - 1) / (n - 1) : 0;
      // Leaders get something to drop, the back of the field something to catch up with.
      const w: [Item, number][] = [['glue', 0.85 - r * 0.75], ['plane', k.pl === 1 ? 0 : 0.3 + r * 0.15], ['fan', 0.12 + r * 0.55]];
      let q = rng.next() * w.reduce((s, x) => s + x[1], 0), got: Item = 'glue';
      for (const [it, v] of w) { q -= v; if (q <= 0) { got = it; break; } }
      k.it = got; b.useIn = rng.range(0.5, 2.6); b.got = ctx.time;
      show(k);
      ctx.sfx('pickup', { rate: got === 'fan' ? 1.15 : 1 }); ctx.buzz(k.id, 'tick');
      ctx.emit('take', { id: k.id, it: got });
    }

    function drive(k: Kart, b: Body, dt: number) {
      const p = ctx.pad(k.id), s = stick(p), done = k.st === 'done';
      b.safe = Math.max(0, b.safe - dt); b.bump = Math.max(0, b.bump - dt); b.hop = Math.max(0, b.hop - dt); b.hopIn -= dt;
      if (b.stun > 0 && (b.stun -= dt) <= 0 && !done) k.st = 'go';
      const free = k.st === 'go' && !ctx.finished;
      if (p.aDown && !done) {
        if (!b.air && free && b.hopIn <= 0) { b.hop = HOP; b.hopIn = HOP_WAIT; ctx.emit('hop', { id: k.id }); ctx.sfx('jump', { vol: 0.14, rate: 1.5 }); }
        if (b.air && !b.trick && free) { b.trick = true; b.stunts++; ctx.sfx('whoosh', { rate: 1.3 }); ctx.emit('trick', { id: k.id }); }
        // A press right at the green light is worth a flying start.
        else if (ctx.time < 0.4 && free) boost(k, 0.8);
      }
      if (p.bDown && free) use(k);

      let fx = Math.sin(k.yaw), fz = Math.cos(k.yaw), f = b.vx * fx + b.vz * fz, l = b.vx * fz - b.vz * fx;
      place(T, b.prog + 1.6 + Math.max(0, f) * 0.16, 0, spot);
      if (b.air) {
        b.vy -= GRAVITY * dt; k.y += b.vy * dt;
        k.x += b.vx * dt; k.z += b.vz * dt;
      } else {
        // The stick says where to go; the road pulls a little too, which hides lag and shaky thumbs.
        let wx = spot.tx, wz = spot.tz, assist = true;
        if (s.m > 0.12 && !done) {
          const ux = s.x / Math.hypot(s.x, s.y), uz = s.y / Math.hypot(s.x, s.y), pull = ux * spot.tx + uz * spot.tz > -0.2 ? 0.5 : 0;
          wx = ux + spot.tx * pull; wz = uz + spot.tz * pull; assist = false;
        } else { place(T, b.prog + 3.4, done ? clamp(b.side, -1, 1) : 0, spot); wx = spot.x - k.x; wz = spot.z - k.z; }
        const drifting = free && p.a && f > 3.5, rate = (drifting ? 4.3 : 3.1) * (assist && !done ? 0.7 : 1);
        const err = free || done ? wrapAngle(Math.atan2(wx, wz) - k.yaw) : 0;
        b.av += (clamp(err * 7, -rate, rate) - b.av) * (1 - Math.exp(-14 * dt));
        k.yaw = wrapAngle(k.yaw + b.av * dt);

        if (drifting) {
          b.charge = Math.min(2.4, b.charge + dt * (0.22 + Math.min(1, Math.abs(b.av) / 2.6) * 1.15));
          const lv = 1 + LEVELS.filter((q) => b.charge >= q).length;
          if (lv === 4 && k.dr === 3) { ctx.sfx('ui_toggle', { rate: 1.3, vol: 0.5 }); ctx.buzz(k.id, 'tick'); }
          if (!k.dr && b.bump <= 0) ctx.sfx('skid', { vol: 0.16, rate: rng.range(0.95, 1.1) });
          k.dr = lv;
        } else if (k.dr) {
          if (free && k.dr > 1) boost(k, BOOSTS[k.dr - 2]!);
          k.dr = 0; b.charge = 0;
        }

        const lead = bodies.get(order[0]!.id)!.prog;
        let max = SPEED * (1 + clamp01((lead - b.prog - 12) / (L * 0.6)) * 0.06);
        max *= 1 - Math.min(1, Math.abs(b.av) / 3) * (drifting ? 0.05 : 0.13);
        if (assist) max *= done ? 0.62 : 0.84;
        let acc = 12;
        if (b.boost > 0) { b.boost -= dt; max *= k.bo === 2 ? 1.5 : 1.4; acc = 34; if (b.boost <= 0) k.bo = 0; }
        if (k.st === 'spin') { max = 0; acc = 7; } else if (k.st === 'flat') { max = 0; acc = 40; } else if (k.st === 'glue') { max = 2; acc = 45; }
        if (ctx.finished) { max = 0; acc = 9; }
        fx = Math.sin(k.yaw); fz = Math.cos(k.yaw); f = b.vx * fx + b.vz * fz; l = b.vx * fz - b.vz * fx;
        f = f < max ? Math.min(max, f + acc * dt) : Math.max(max, f - Math.max(8, k.st === 'go' ? 0 : acc) * dt);
        const l0 = Math.abs(l);
        l *= Math.exp(-(drifting ? 3.4 : k.st === 'spin' ? 1.5 : 9.5) * dt);
        if (k.st === 'go' && f < max * 1.05) f += (l0 - Math.abs(l)) * 0.6; // a slide turns back into speed
        b.vx = fx * f + fz * l; b.vz = fz * f - fx * l;
        k.x += b.vx * dt; k.z += b.vz * dt;
      }

      locate(T, k.x, k.z, b.prog, here);
      let d = here.at - (((b.prog % L) + L) % L);
      if (d > L / 2) d -= L; else if (d < -L / 2) d += L;
      const before = b.prog;
      b.prog += d; b.side = here.side;

      // Kerbs: slide along, lose a little, never get stuck.
      if (Math.abs(b.side) > REACH) {
        place(T, b.prog, Math.sign(b.side) * REACH, spot);
        k.x = spot.x; k.z = spot.z;
        const nx = -spot.tz * Math.sign(b.side), nz = spot.tx * Math.sign(b.side), vn = b.vx * nx + b.vz * nz;
        if (vn > 0) {
          const v = Math.hypot(b.vx, b.vz) || 1, keep = 1 - 0.3 * (vn / v);
          b.vx = (b.vx - nx * vn) * keep - nx * vn * 0.3; b.vz = (b.vz - nz * vn) * keep - nz * vn * 0.3;
          if (!b.air) k.yaw = wrapAngle(k.yaw + wrapAngle(Math.atan2(spot.tx, spot.tz) - k.yaw) * Math.min(1, dt * 5));
          if (vn > 2.6 && b.bump <= 0) { b.bump = 0.4; ctx.sfx('bump_car', { vol: clamp(vn / 12, 0.15, 0.6), rate: 1.2 }); ctx.emit('bump', { x: k.x + nx * 0.8, z: k.z + nz * 0.8, p: clamp01(vn / 8) }); }
        }
        b.side = Math.sign(b.side) * REACH;
      }

      // Up the wedge, over the gap, down on the other side.
      const J = T.jump, at = ((b.prog % L) + L) % L;
      if (J && !b.air) {
        if (at >= J.from && at < J.to) {
          const v = Math.max(8.8, Math.hypot(b.vx, b.vz)), sec = (J.to - J.from) / v + 0.1;
          place(T, J.from, 0, spot);
          // Aim a little toward the middle, so nobody lands on the kerb.
          b.vx = spot.tx * v + spot.tz * b.side * 0.35 / sec; b.vz = spot.tz * v - spot.tx * b.side * 0.35 / sec;
          b.vy = (GRAVITY * sec) / 2 - RAMP_H / sec; k.y = RAMP_H; b.air = true; b.trick = false; b.trickAt = rng.range(0.12, 0.6);
          k.dr = 0; b.charge = 0;
          ctx.sfx('spring', { vol: 0.6 }); ctx.emit('jump', { id: k.id });
        } else k.y = at > J.ramp && at < J.from ? RAMP_H * ((at - J.ramp) / RAMP) : 0;
      } else if (b.air && k.y <= 0 && b.vy < 0) {
        k.y = 0; b.air = false;
        ctx.sfx('land', { vol: 0.7 }); ctx.emit('land', { id: k.id });
        if (b.trick && k.st === 'go') boost(k, 0.7);
      }

      if (k.st === 'go' && !b.air) {
        for (const q of T.pads) if (at > q.at && at < q.at + PAD_LEN && Math.abs(b.side - q.side * HALF) < PAD_HALF + 0.3 && b.boost < 0.45) boost(k, 0.75);
        if (!k.it) for (let i = 0; i < T.boxes.length; i++) {
          const x = T.boxes[i]!;
          if (back[i]! > 0 || Math.hypot(x.x - k.x, x.z - k.z) > 1.3) continue;
          back[i] = 3.6; state.boxes = state.boxes.slice(0, i) + '0' + state.boxes.slice(i + 1);
          ctx.emit('box', { i }); pick(k); break;
        }
        if (b.safe <= 0 && b.hop <= 0) for (const g of state.glue) {
          const m = glueMeta.get(g.id)!;
          if (Math.hypot(g.x - k.x, g.z - k.z) > GLUE_R + 0.5 || (m.by === k.id && ctx.time - m.born < 1.3)) continue;
          if (stop(k, 'glue', m.by)) { ctx.sfx('squash', { rate: 0.8 }); if (--m.left <= 0) state.glue = state.glue.filter((q) => q !== g); }
          break;
        }
      }

      if (!b.doneNo && b.prog >= goal && !ctx.finished) {
        b.doneNo = ++finished; b.doneAt = ctx.time - (b.prog - goal) / Math.max(4, Math.hypot(b.vx, b.vz));
        k.st = 'done'; k.dr = 0; k.bo = 0; k.it = '';
        if (finished === 1) endAt = ctx.time + 9;
        ctx.sfx(finished === 1 ? 'cheer_big' : 'cheer', { vol: finished === 1 ? 1 : 0.4 }); if (finished === 1) ctx.sfx('fanfare_small');
        const gap = finished > 1 ? b.doneAt - lastDone : 9;
        lastDone = b.doneAt;
        ctx.emit('done', { id: k.id, place: finished, gap: Math.round(gap * 100) / 100 });
        ctx.buzz(k.id, finished === 1 ? 'win' : 'tick');
        ctx.control(k.id, { kind: 'info', icon: finished === 1 ? '🏆' : '🏁', title: finished === 1 ? 'You won the race' : `You came in ${nth(finished)}`, body: finished === 1 ? 'Take a lap of honour. It drives itself.' : 'Tape held, wheels on. That counts.', tone: 'good' });
      } else if (!b.doneNo && Math.floor(b.prog / L) > Math.floor(before / L) && b.prog > L * 0.5) ctx.emit('lap', { id: k.id });
    }

    function collide() {
      for (let i = 0; i < karts.length; i++) for (let j = i + 1; j < karts.length; j++) {
        const p = karts[i]!, q = karts[j]!;
        if (p.st === 'done' || q.st === 'done' || Math.abs(p.y - q.y) > 1.2) continue;
        const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1e-3, over = KART_R * 2 - d;
        if (over <= 0) continue;
        const a = bodies.get(p.id)!, b = bodies.get(q.id)!, nx = dx / d, nz = dz / d;
        const ma = p.bo === 2 ? 4 : p.bo ? 1.7 : 1, mb = q.bo === 2 ? 4 : q.bo ? 1.7 : 1, ka = mb / (ma + mb), kb = 1 - ka;
        p.x -= nx * over * ka; p.z -= nz * over * ka; q.x += nx * over * kb; q.z += nz * over * kb;
        const close = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
        if (close <= 0) continue;
        const imp = close * 1.45;
        a.vx -= nx * imp * ka; a.vz -= nz * imp * ka; b.vx += nx * imp * kb; b.vz += nz * imp * kb;
        if (close > 2.4 && a.bump <= 0 && b.bump <= 0) {
          a.bump = b.bump = 0.35;
          ctx.sfx('bump_car', { vol: clamp(close / 9, 0.25, 0.8), rate: rng.range(0.9, 1.1) });
          ctx.emit('bump', { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, p: clamp01(close / 7), a: p.id, b: q.id });
          if (close > 4) ctx.buzz([p.id, q.id], 'tick');
        }
      }
    }

    function fly(dt: number) {
      if (!state.planes.length) return;
      const flying = state.planes;
      state.planes = flying.filter((a) => {
        const m = planeMeta.get(a.id)!, to = kart(a.to), tb = bodies.get(a.to)!, age = ctx.time - m.born;
        const dx = to.x - a.x, dz = to.z - a.z, d = Math.hypot(dx, dz);
        a.yaw = wrapAngle(a.yaw + clamp(wrapAngle(Math.atan2(dx, dz) - a.yaw), -dt * (3 + age * 5), dt * (3 + age * 5)));
        const v = 10.5 + age * 2.5;
        a.x += Math.sin(a.yaw) * v * dt; a.z += Math.cos(a.yaw) * v * dt;
        a.y += ((d < 4 ? to.y + 1.1 : 3.4) - a.y) * (1 - Math.exp(-(d < 4 ? 7 : 2.5) * dt));
        if (d < 4.5 && !m.near) { m.near = true; ctx.sfx('sting_suspense', { vol: 0.35, rate: 1.4 }); ctx.buzz(a.to, 'tick'); }
        if (to.st === 'done' || age > 6) { ctx.emit('fizzle', { x: a.x, z: a.z }); return false; }
        if (d > 0.95 && !m.at) return true;
        if (tb.hop > 0 || tb.air) { ctx.sfx('whoosh', { rate: 1.4 }); ctx.emit('dodge', { id: a.to }); return false; }
        m.at ||= ctx.time;
        if (ctx.time - m.at < GRACE) { a.x = to.x; a.z = to.z; return true; }
        if (stop(to, 'spin', m.by)) ctx.sfx('hit_soft'); else ctx.emit('fizzle', { x: a.x, z: a.z });
        return false;
      });
      if (state.planes.length !== flying.length) for (const a of flying) if (!state.planes.includes(a)) show(kart(a.to));
    }

    /** The house cat takes an interest in whoever leads. */
    function cat(dt: number) {
      const boss = order.find((k) => k.st !== 'done'), W = 1.45;
      if (state.paw) {
        pawAt += dt;
        const paw = state.paw;
        if (!paw.down) {
          paw.prog = Math.min(1, pawAt / W);
          if (pawAt < W) return;
          paw.down = true;
          ctx.sfx('thud'); ctx.sfx('rumble', { vol: 0.4 }); ctx.emit('paw', { x: paw.x, z: paw.z });
          for (const k of karts) if (k.y < 1.5 && Math.hypot(k.x - paw.x, k.z - paw.z) < PAW_R + 0.35 && stop(k, 'flat', null)) ctx.sfx('squash');
        } else if (pawAt > W + 0.55) { state.paw = null; pawIn = rng.range(4, 5.5) - (lapShown >= T.laps ? 1.6 : 0); }
        return;
      }
      if (!boss || finished) return;
      const b = bodies.get(boss.id)!;
      if (b.prog < goal * 0.42 || goal - b.prog < 22) return;
      if ((pawIn -= dt) > 0) return;
      let at = b.prog + 12.5;
      while (inGap(T, at % L, -4.5)) at += 2;
      const side = rng.chance(0.75) ? Math.sign(b.side || 1) : -Math.sign(b.side || 1);
      place(T, at, side * 0.85, spot);
      state.paw = { x: spot.x, z: spot.z, prog: 0, down: false }; pawAt = 0;
      ctx.sfx('cat', { vol: 0.9 }); ctx.emit('cat', { x: spot.x });
    }

    function end() {
      rank();
      const scores: Record<Pid, number> = {}, display: Record<Pid, string> = {}, stats: Record<Pid, Record<string, number>> = {};
      for (const k of karts) {
        const b = bodies.get(k.id)!;
        scores[k.id] = b.doneNo ? 2000 - b.doneAt : (b.prog / goal) * 1000;
        display[k.id] = b.doneNo ? `${b.doneAt.toFixed(1)} s` : `${Math.max(0, Math.floor((b.prog / goal) * 100))}% there`;
        stats[k.id] = { hits: b.hits, falls: b.spins, stunts: b.stunts };
      }
      state.paw = null; state.planes = [];
      ctx.emit('podium', { order: order.map((k) => k.id) });
      ctx.finish({ scores, display, stats }, { outro: 4.2 });
      hud();
    }

    hud();
    return {
      state,
      tick(dt) {
        for (const k of karts) drive(k, bodies.get(k.id)!, dt);
        collide();
        if (ctx.finished) return;
        fly(dt);
        cat(dt);
        for (let i = 0; i < back.length; i++) if (back[i]! > 0 && (back[i]! -= dt) <= 0) state.boxes = state.boxes.slice(0, i) + '1' + state.boxes.slice(i + 1);
        if (state.glue.length && ctx.time - glueMeta.get(state.glue[0]!.id)!.born > 13) state.glue = state.glue.slice(1);
        rank();
        const lap = clamp(Math.floor(bodies.get(order[0]!.id)!.prog / L) + 1, 1, T.laps);
        if (lap > lapShown) {
          lapShown = lap; hud();
          if (lap === T.laps) { ctx.banner('Final lap', { sub: 'Longer boosts. A cat with plans.', color: '#ffd23f' }); ctx.emit('last'); ctx.sfx('bell'); pawIn = Math.min(pawIn, 1.5); }
        }
        if (finished) {
          hud();
          const left = karts.length - finished;
          // Everybody home: a breath to see who came in how, then the podium. Nobody waits long for the last one.
          if (left < 2) endAt = Math.min(endAt, ctx.time + (left ? 3 : 1.1));
          if (ctx.time >= endAt) end();
        } else if (ctx.time > 130) end();
      },

      bot(pid, p, dt) {
        const k = kart(pid), b = bodies.get(pid)!, skill = ctx.skill(pid);
        if (k.st === 'done') { p.a = false; return; }
        const at = ((b.prog % L) + L) % L;
        // Pick a lane now and then: inside of the next bend, more or less, away from trouble.
        if ((b.laneIn -= dt) <= 0) {
          b.laneIn = rng.range(0.35, 1.1);
          const turn = bend(T, at + 5) + bend(T, at + 8);
          b.lane = clamp(turn * 6 * skill + rng.gauss() * (1.25 - skill * 0.7), -1.55, 1.55);
          const next = T.boxes.find((x) => { const g = ((x.at - at) % L + L) % L; return g > 1 && g < 9; });
          if (next && !k.it && rng.chance(0.75)) b.lane = next.side * rng.range(-1, 1);
          for (const g of state.glue) {
            const dx = g.x - k.x, dz = g.z - k.z, f = dx * Math.sin(k.yaw) + dz * Math.cos(k.yaw);
            if (f > 0.5 && f < 8 && rng.chance(0.25 + skill * 0.7)) { locate(T, g.x, g.z, b.prog + f, here); b.lane = here.side > 0 ? -1.5 : 1.5; b.laneIn = 0.6; }
          }
          if (state.paw && rng.chance(0.3 + skill * 0.6)) {
            const d = Math.hypot(state.paw.x - k.x, state.paw.z - k.z);
            if (d < 11) { locate(T, state.paw.x, state.paw.z, b.prog + d, here); b.lane = here.side > 0 ? -1.6 : 1.6; b.laneIn = 0.7; }
          }
        }
        b.wob += dt * (1.3 + (1 - skill) * 1.2);
        const reach = 2.2 + skill * 1.9;
        place(T, b.prog + reach, b.lane, spot);
        const a = Math.atan2(spot.x - k.x, spot.z - k.z) + Math.sin(b.wob) * (1 - skill) * 0.5;
        p.x += (Math.sin(a) - p.x) * Math.min(1, dt * 14); p.y += (Math.cos(a) - p.y) * Math.min(1, dt * 14);

        // Drift through real bends, let go at the exit or when greed says enough.
        const now = Math.abs(bend(T, at + 1.5)), soon = Math.abs(bend(T, at + 3.5));
        if (!b.drift) { if (Math.max(now, soon) > 0.1 && rng.chance(dt * (1 + skill * 9))) b.drift = true; } else if ((now < 0.07 && soon < 0.07) || (k.dr > 2 && rng.chance(dt * 2.2 * (1.2 - skill)))) b.drift = false;
        if (b.air) { b.drift = false; if (!b.trick && b.vy < b.trickAt * 14 - 3 && rng.chance(dt * (1 + skill * 7))) { p.tapA(); return; } }
        p.a = b.drift;

        for (const q of state.planes) {
          if (q.to !== pid || Math.hypot(q.x - k.x, q.z - k.z) > 2.6) continue;
          b.dodge ??= rng.chance(0.12 + skill * 0.45);
          if (b.dodge && b.hop <= 0) p.tapA();
        }
        // The hop also clears glue, if it comes at the right moment.
        if (state.glue.length && !b.air && b.hop <= 0 && b.safe <= 0) {
          const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw), v = Math.hypot(b.vx, b.vz);
          for (const g of state.glue) {
            const dx = g.x - k.x, dz = g.z - k.z, f = dx * fx + dz * fz;
            if (g.id === b.leap || f < 0.8 || f > 1.2 + v * 0.16 || Math.abs(dx * fz - dz * fx) > 1.5) continue;
            b.leap = g.id;
            if (rng.chance(0.1 + skill * 0.5)) p.tapA();
            break;
          }
        }
        if (k.it && (b.useIn -= dt) <= 0) {
          const gap = karts.some((o) => { const d = b.prog - bodies.get(o.id)!.prog; return o !== k && d > 1 && d < 9; });
          if (k.it === 'glue' ? gap || ctx.time - b.got > 5 : k.it === 'fan' ? soon < 0.1 || ctx.time - b.got > 5 : true) p.tapB();
        }
      },

      timeout: () => ({ scores: Object.fromEntries(karts.map((k) => [k.id, bodies.get(k.id)!.prog])) }),
    };
  },
});
