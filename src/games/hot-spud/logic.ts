import { defineLogic, type ControllerSpec, type GameResult, type Pid } from '@/shared/types';
import { approach, clamp, stick, TAU } from '@/shared/math';

/** Radii shared with the picture. */
export const BODY = 0.84, LEG = 0.5, BLOCK = 0.95, VAC = 1.15;
export const LEGS = [[-3.1, -1.9], [3.1, -1.9], [-3.1, 1.9], [3.1, 1.9]] as const;
/** Seconds a thrown cushion is in the air, and how wide it hits. */
export const TOSS = 0.85, CUSHION = 1.7;
/** Seconds a fresh potato takes to drop into someone's paws. */
export const DROP = 1.15;

const SPEED = 5.8, HOT_SPEED = 6.6, ACCEL = 42, DASH = 14.5, DASH_SEC = 0.2, DASH_CD = 1.9, SAFE = 0.75, FUMBLE = 0.42, TOSS_CD = 4.5, BREAK = 1.5;
/** Seconds from the bang until the thrower lands on the rug. */
export const SWAP_FLY = 1.25;
/** Half width and depth of the pillow fort by the number of players still in it. */
const FORT: Record<number, [number, number]> = { 8: [12.3, 6.3], 7: [11.9, 6.1], 6: [11.4, 5.8], 5: [10.8, 5.5], 4: [10.1, 5.2], 3: [9, 4.8], 2: [8, 4.4] };
/**
 * How many are left on the rug after each round, by the number of players. The first round costs nobody anything, it shows
 * how things go. Every round drops as many potatoes as it takes, so a cushion that brings somebody back never makes the
 * others on the sofa wait longer.
 */
const LADDER: Record<number, number[]> = { 2: [2, 2, 1], 3: [3, 2, 1], 4: [4, 3, 2, 1], 5: [5, 3, 2, 1], 6: [6, 4, 3, 2, 1], 7: [7, 5, 3, 2, 1], 8: [8, 5, 3, 2, 1] };
/** Length of a fuse in seconds, shorter once people are waiting, stretched for small parties so everybody gets a proper show. */
const FUSE = 7.4, QUICK = 6.8, STRETCH: Record<number, number> = { 2: 1.3, 3: 1.4, 4: 1.35, 5: 1.3, 6: 1.05 };

export interface Toy { id: Pid; x: number; z: number; st: 'in' | 'out'; rdy: boolean; /** stunned */ hurt: boolean }
export interface Spud {
  id: number;
  /** Who has it, or whose hands it is falling into. */
  by: Pid;
  /** drop = falling from the ceiling, hot = live */
  st: 'drop' | 'hot';
  /** 0 = just lit, 1 = bang */
  heat: number;
}
export interface State {
  toys: Toy[];
  spuds: Spud[];
  fort: { x2: number; z2: number };
  blocks: { id: string; x: number; z: number; rot: number }[];
  vac: { x: number; z: number; dir: number } | null;
  /** The coffee table is still standing over the arena. */
  table: boolean;
  /** Where the players on the sofa aim their cushions. */
  aims: { id: Pid; x: number; z: number; rdy: boolean }[];
  /** Who sits in which seat of the sofa. Whoever gets back in leaves a gap for the next one. */
  seats: (Pid | null)[];
}

interface Body {
  vx: number; vz: number; dash: number; cd: number; stun: number; safe: number; /** on the way back from the sofa: nobody can hand over a potato */ air: number; from: Pid | null; outAt: number; passes: number; held: number;
  /** last cushion that hit: who threw it and in which round. Whoever goes bang in the same round makes room for the thrower. */
  hitBy: Pid | null; hitAt: number; back: boolean;
  think: number; target: Pid | null; tx: number; tz: number; taste: number; wx: number; wz: number; shook: number; nerve: number;
  /** Whom this bot believes to be holding a potato. News travels at the speed of its reactions. */
  news: { at: number; who: Pid[] }[]; known: Pid[];
}

const pad = (rdy: boolean, hot: boolean): ControllerSpec => ({
  kind: 'pad', stick: true, buttons: [{ id: 'a', label: 'LUNGE', icon: 'dash', disabled: !rdy }],
  ...(hot ? { title: 'You have the spud', note: 'Touch someone. Quickly.', color: '#ff4438' } : {}),
});
const PADS = [pad(false, false), pad(true, false), pad(false, true), pad(true, true)];
const sofaPad = (rdy: boolean, swap: boolean): ControllerSpec => ({ kind: 'pad', stick: true, title: swap ? 'Take their place' : 'Best seat in the house', note: swap ? 'Hit whoever blows up next' : 'Aim and throw cushions', buttons: [{ id: 'a', label: 'THROW', icon: 'throw', disabled: !rdy }] });
const SOFA = [sofaPad(false, false), sofaPad(true, false), sofaPad(false, true), sofaPad(true, true)];
/** After the first round everybody comes back. */
const SINGED: ControllerSpec = { kind: 'info', title: 'That one was free', note: 'Back in a moment' };

export default defineLogic<State>({
  create(ctx) {
    const n = ctx.players.length, rng = ctx.rng, [w0, d0] = FORT[n]!;
    const state: State = {
      toys: ctx.players.map((p, i) => { const a = (i / n) * TAU + Math.PI / 2 + (n % 2 ? 0 : Math.PI / n); return { id: p.id, x: Math.cos(a) * w0 * 0.62, z: Math.sin(a) * d0 * 0.68, st: 'in', rdy: true, hurt: false }; }),
      spuds: [],
      fort: { x2: w0, z2: d0 },
      blocks: [['S', -0.78, -0.72, 0.3], ['P', 0.8, -0.7, -0.4], ['U', -0.8, 0.74, -0.2], ['D', 0.77, 0.72, 0.5]].map(([id, x, z, rot]) => ({ id: id as string, x: (x as number) * w0, z: (z as number) * d0, rot: rot as number })),
      vac: null, table: true, aims: [], seats: [],
    };
    const bodies = new Map<Pid, Body>(ctx.players.map((p) => [p.id, { vx: 0, vz: 0, dash: 0, cd: 0, stun: 0, safe: 0, air: 0, from: null, outAt: 0, passes: 0, held: 0, hitBy: null, hitAt: 0, back: false, news: [], known: [], think: rng.range(0, 0.4), target: null, tx: 0, tz: 0, taste: rng.range(0, 1), wx: 0, wz: 0, shook: 0, nerve: rng.range(0.8, 1.25) }]));
    const blockV = state.blocks.map(() => ({ x: 0, z: 0, spin: 0 }));
    const body = (pid: Pid) => bodies.get(pid)!, toy = (pid: Pid) => state.toys.find((t) => t.id === pid)!;
    const inside = () => state.toys.filter((t) => t.st === 'in');
    const holds = (pid: Pid) => state.spuds.some((s) => s.by === pid && s.st === 'hot');
    const legs = () => (state.table ? LEGS : []);
    const fuses = new Map<number, { len: number; t: number }>();
    let round = 0, serial = 0, want: [number, number] = [w0, d0], next: { cancel(): void } | null = null;

    const wire = (pid: Pid) => { const t = toy(pid); if (t.st === 'in') ctx.control(pid, PADS[(t.rdy ? 1 : 0) + (holds(pid) ? 2 : 0)]!); };
    // No numbers on the plates: the only thing that counts is who is still on the rug.
    const hud = () => ctx.hud({ out: state.toys.filter((t) => t.st === 'out').map((t) => t.id), label: `${inside().length} left` });
    /** Who should be left when this round is over. */
    const target = () => LADDER[n]![Math.min(round, LADDER[n]!.length) - 1] ?? 1;
    /** A seat on the sofa still leads somewhere, once each, until the last two are found. */
    const open = (pid: Pid) => round > 1 && target() > 2 && !body(pid).back;
    const sofa = (pid: Pid) => ctx.control(pid, SOFA[(body(pid).cd <= 0 ? 1 : 0) + (open(pid) ? 2 : 0)]!);
    ctx.control('all', PADS[1]!);
    hud();

    // ---- Potatoes --------------------------------------------------------------------------------------------------
    function serve() {
      next = null;
      round++;
      const live = inside(), many = clamp(round === 1 ? n - LADDER[n]![1]! : live.length - target(), 1, Math.min(3, live.length - 1));
      // Whoever has suffered least so far is more likely to be served.
      const luck = new Map(live.map((p) => [p.id, body(p.id).held + rng.range(-4, 4)])), order = rng.shuffle(live).sort((a, b) => luck.get(a.id)! - luck.get(b.id)!);
      for (let i = 0; i < many; i++) {
        const to = order[i]!, id = ++serial;
        state.spuds.push({ id, by: to.id, st: 'drop', heat: 0 });
        fuses.set(id, { len: ((round > 2 ? QUICK : FUSE) + rng.range(-1.2, 1.2)) * (STRETCH[n] ?? 1) + i * rng.range(0.8, 1.3), t: 0 });
        ctx.after(DROP, () => {
          const s = state.spuds.find((x) => x.id === id);
          if (!s) return;
          s.st = 'hot';
          ctx.sfx('catch'); ctx.sfx('fuse'); ctx.buzz(s.by, 'hit'); ctx.emit('catch', { id: s.by });
          wire(s.by);
        });
      }
      ctx.sfx('bomb_drop', { vol: 0.6 });
      ctx.emit('serve', { n: many });
      if (round === 1) ctx.banner('First bang is free', { sub: 'After that it counts', color: '#ffd98a', sec: 1.8 });
      else if (live.length === 2) ctx.banner('Last two', { sub: 'One potato', color: '#ffd98a' });
      if (round === 2) startVac();
    }
    ctx.after(0.5, serve);

    function pass(s: Spud, a: Toy, b: Toy) {
      const p = body(a.id), q = body(b.id);
      s.by = b.id; p.passes++; q.safe = SAFE; q.from = a.id; p.dash = 0;
      const dx = b.x - a.x, dz = b.z - a.z, m = Math.hypot(dx, dz) || 1;
      // The giver bounces off, the taker stumbles: a moment to understand what just happened.
      p.vx = -(dx / m) * 5; p.vz = -(dz / m) * 5; q.vx += (dx / m) * 4; q.vz += (dz / m) * 4; q.stun = Math.max(q.stun, FUMBLE);
      const heat = s.heat;
      ctx.sfx('throw'); ctx.sfx('catch', { rate: 1 + heat * 0.4 }); if (heat > 0.8) ctx.sfx('gasp', { vol: 0.8 });
      ctx.buzz(b.id, 'hit'); ctx.buzz(a.id, 'tick');
      ctx.emit('pass', { from: a.id, to: b.id, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, late: heat > 0.85 });
      wire(a.id); wire(b.id);
    }

    function bang(s: Spud) {
      const t = toy(s.by), b = body(s.by);
      state.spuds = state.spuds.filter((x) => x !== s);
      t.st = 'out'; t.hurt = false; b.outAt = ctx.time;
      ctx.sfx('explosion'); ctx.sfx('splat', { vol: 0.8 }); ctx.sfx('aww', { vol: 0.6 });
      ctx.buzz(t.id, 'lose');
      const gap = state.seats.indexOf(null), seat = gap < 0 ? state.seats.length : gap;
      state.seats[seat] = t.id;
      ctx.emit('bang', { id: t.id, x: t.x, z: t.z, seat });
      for (const o of inside()) {
        const dx = o.x - t.x, dz = o.z - t.z, m = Math.hypot(dx, dz) || 1, q = body(o.id);
        if (m < 5) { const k = (1 - m / 5) * 13; q.vx += (dx / m) * k; q.vz += (dz / m) * k; q.stun = Math.max(q.stun, 0.35); ctx.buzz(o.id, 'hit'); }
      }
      state.blocks.forEach((k, i) => { const dx = k.x - t.x, dz = k.z - t.z, m = Math.hypot(dx, dz) || 1; if (m < 6) { blockV[i]!.x += (dx / m) * (6 - m) * 2; blockV[i]!.z += (dz / m) * (6 - m) * 2; blockV[i]!.spin += (6 - m) * 0.8 * (i % 2 ? 1 : -1); } });
      const free = round === 1;
      if (free) ctx.control(t.id, SINGED); else { state.aims.push({ id: t.id, x: 0, z: 0, rdy: false }); b.cd = 1.6; }
      const k = b.hitBy ? toy(b.hitBy) : null;
      if (k && k.st === 'out' && k !== t && b.hitAt === round && open(k.id)) swap(k, t);
      if (!free) hud();
      for (const a of state.aims) sofa(a.id);
      const left = inside();
      if (left.length <= 1 && !free) { end(); return; }
      if (!state.spuds.length && !next) {
        if (free) {
          // Everybody who went off dusts themselves down and hops back in.
          ctx.after(1.1, () => { const back = state.toys.filter((q) => q.st === 'out'); back.forEach((q, i) => home(q, (i - (back.length - 1) / 2) * 4)); ctx.sfx('cheer', { vol: 0.6 }); ctx.banner('Now it counts', { color: '#ffd98a', sec: 1.2 }); });
          next = ctx.after(BREAK + 0.7, serve);
          return;
        }
        ctx.after(0.6, () => {
          want = FORT[left.length] ?? FORT[2]!; ctx.sfx('slide'); ctx.emit('shrink');
          // Room for the last act.
          if (left.length <= 3 && state.table) { state.table = false; ctx.sfx('whoosh_big'); ctx.banner('No more table', { sub: 'Somebody needed it', color: '#ffd98a', sec: 1.3 }); }
        });
        next = ctx.after(BREAK, serve);
      }
    }

    /** Off the sofa, back on the rug: the reward for a cushion at the right moment. */
    function swap(k: Toy, t: Toy) {
      const b = body(k.id);
      b.back = true;
      home(k, state.fort.x2 * (t.x > 0 ? -0.5 : 0.5));
      ctx.after(SWAP_FLY - 0.3, () => { ctx.sfx('powerup'); ctx.sfx('cheer_big', { vol: 0.8 }); ctx.banner(`${ctx.player(k.id).name} is back`, { sub: 'Cushion, right on time', color: '#ffd98a', sec: 1.4 }); });
      ctx.buzz(k.id, 'win');
    }
    /** One big leap from the sofa onto the rug. */
    function home(k: Toy, x: number) {
      const b = body(k.id);
      state.aims = state.aims.filter((a) => a.id !== k.id); state.seats = state.seats.map((id) => (id === k.id ? null : id));
      k.st = 'in'; k.hurt = false; k.x = clamp(x, -state.fort.x2 + 1.5, state.fort.x2 - 1.5); k.z = -state.fort.z2 + 2.4;
      b.vx = b.vz = b.dash = b.cd = 0; b.stun = b.air = SWAP_FLY; b.safe = 0; b.from = null; b.outAt = 0; b.target = null; b.hitBy = null;
      ctx.emit('swap', { id: k.id, x: k.x, z: k.z });
      wire(k.id);
    }

    // ---- Vacuum ----------------------------------------------------------------------------------------------------
    let vacT = 0, vacTurn = 0;
    function startVac() {
      if (state.vac) return;
      state.vac = { x: -state.fort.x2 - 3, z: rng.range(-1, 1) * state.fort.z2 * 0.5, dir: 0 };
      vacT = 0; ctx.sfx('engine', { vol: 0.7 }); ctx.emit('vac');
      ctx.banner('Vacuum!', { sub: 'It means well', color: '#ffd98a', sec: 1.2 });
    }
    function tickVac(dt: number) {
      const v = state.vac;
      if (!v || ctx.finished) return;
      vacT += dt; vacTurn = Math.max(0, vacTurn - dt);
      const speed = vacTurn > 0 ? 0 : 3.6;
      if (inside().length <= 2) {
        // The last two get the rug to themselves.
        v.dir = Math.atan2(-v.z * 0.3, v.x < 0 ? -1 : 1); v.x += Math.cos(v.dir) * 6 * dt; v.z += Math.sin(v.dir) * 6 * dt;
        if (Math.abs(v.x) > state.fort.x2 + 4) state.vac = null;
        return;
      }
      if (vacTurn > 0) v.dir += dt * 2.6;
      v.x += Math.cos(v.dir) * speed * dt; v.z += Math.sin(v.dir) * speed * dt;
      const X = state.fort.x2 - VAC, Z = state.fort.z2 - VAC, bump = () => { if (vacTurn <= 0) { vacTurn = rng.range(0.45, 1.1); ctx.sfx('bump_car', { vol: 0.35 }); } };
      if (v.x < -X && vacT < 3 && Math.cos(v.dir) > 0) { /* still driving in through the cushions */ } else if (Math.abs(v.x) > X) { v.x = clamp(v.x, -X, X); bump(); }
      if (Math.abs(v.z) > Z) { v.z = clamp(v.z, -Z, Z); bump(); }
      for (const [x, z] of legs()) { const dx = v.x - x, dz = v.z - z, d = Math.hypot(dx, dz) || 1, r = VAC + LEG; if (d < r) { v.x = x + (dx / d) * r; v.z = z + (dz / d) * r; bump(); } }
      for (const t of state.toys) {
        if (t.st === 'out') continue;
        const dx = t.x - v.x, dz = t.z - v.z, d = Math.hypot(dx, dz) || 1, r = VAC + BODY;
        if (d > r) continue;
        const b = body(t.id);
        t.x = v.x + (dx / d) * r; t.z = v.z + (dz / d) * r;
        if (b.shook <= 0) { b.shook = 0.8; b.vx = (dx / d) * 8; b.vz = (dz / d) * 8; b.stun = Math.max(b.stun, 0.18); ctx.sfx('boing', { vol: 0.5 }); ctx.buzz(t.id, 'tick'); ctx.emit('bonk', { id: t.id, x: v.x + (dx / d) * VAC, z: v.z + (dz / d) * VAC }); }
      }
    }

    // ---- Cushions from the sofa ------------------------------------------------------------------------------------
    function throwCushion(a: State['aims'][number]) {
      const x = a.x, z = a.z;
      ctx.sfx('swing', { vol: 0.6 });
      ctx.emit('toss', { id: a.id, x, z });
      ctx.after(TOSS, () => {
        ctx.sfx('hit_soft'); ctx.emit('flop', { id: a.id, x, z });
        for (const t of inside()) {
          const dx = t.x - x, dz = t.z - z, m = Math.hypot(dx, dz);
          if (m > CUSHION + BODY * 0.5) continue;
          const b = body(t.id);
          b.vx = (dx / (m || 1)) * 7; b.vz = (dz / (m || 1)) * 7; b.stun = Math.max(b.stun, 0.42);
          b.hitBy = a.id; b.hitAt = round;
          ctx.sfx('laugh', { vol: 0.5 }); ctx.buzz(t.id, 'hit'); ctx.emit('bonk', { id: t.id, x: t.x, z: t.z });
        }
      });
    }

    // ---- Movement --------------------------------------------------------------------------------------------------
    function tickToy(t: Toy, b: Body, dt: number) {
      const p = ctx.pad(t.id), s = ctx.finished ? { x: 0, y: 0, m: 0 } : stick(p), hot = holds(t.id);
      b.cd = Math.max(0, b.cd - dt); b.dash = Math.max(0, b.dash - dt); b.safe = Math.max(0, b.safe - dt); b.stun = Math.max(0, b.stun - dt); b.air = Math.max(0, b.air - dt); b.shook = Math.max(0, b.shook - dt);
      if (hot) b.held += dt;
      if (p.aDown && b.cd <= 0 && b.stun <= 0 && !ctx.finished) {
        let dx = s.x, dz = s.y, m = Math.hypot(dx, dz);
        if (m < 0.2) { dx = b.vx; dz = b.vz; m = Math.hypot(dx, dz) || 1; }
        b.vx = (dx / m) * DASH; b.vz = (dz / m) * DASH; b.dash = DASH_SEC; b.cd = DASH_CD;
        ctx.sfx('dash', { vol: 0.7 }); ctx.emit('dash', { id: t.id });
      }
      if (b.dash <= 0) {
        const top = hot ? HOT_SPEED : SPEED, a = ACCEL * (b.stun > 0 ? 0.35 : 1) * dt, k = b.stun > 0 ? 0 : 1;
        b.vx = approach(b.vx, s.x * top * k, a); b.vz = approach(b.vz, s.y * top * k, a);
      }
      t.x += b.vx * dt; t.z += b.vz * dt;
      const hurt = b.stun > 0.05, rdy = b.cd <= 0;
      if (hurt !== t.hurt) t.hurt = hurt;
      if (rdy !== t.rdy) { t.rdy = rdy; wire(t.id); }
    }
    function walls(t: Toy, b: Body) {
      const X = state.fort.x2 - BODY, Z = state.fort.z2 - BODY;
      if (Math.abs(t.x) > X) { t.x = clamp(t.x, -X, X); if (b.vx * t.x > 0) b.vx *= -0.35; }
      if (Math.abs(t.z) > Z) { t.z = clamp(t.z, -Z, Z); if (b.vz * t.z > 0) b.vz *= -0.35; }
    }
    function furniture(t: Toy, b: Body) {
      for (const [x, z] of legs()) {
        const dx = t.x - x, dz = t.z - z, d = Math.hypot(dx, dz) || 1, r = LEG + BODY;
        if (d >= r) continue;
        t.x = x + (dx / d) * r; t.z = z + (dz / d) * r;
        const into = (b.vx * dx + b.vz * dz) / d;
        if (into < 0) { b.vx -= (dx / d) * into; b.vz -= (dz / d) * into; if (into < -10) { ctx.sfx('wood'); ctx.emit('bonk', { id: t.id, x, z }); b.stun = 0.3; b.dash = 0; } }
      }
      state.blocks.forEach((k, i) => {
        const dx = t.x - k.x, dz = t.z - k.z, d = Math.hypot(dx, dz) || 1, r = BLOCK + BODY, over = r - d;
        if (over <= 0) return;
        const v = blockV[i]!, nx = dx / d, nz = dz / d, into = b.vx * nx + b.vz * nz;
        t.x += nx * over * 0.75; t.z += nz * over * 0.75; k.x -= nx * over * 0.25; k.z -= nz * over * 0.25;
        if (into < 0) { const push = -into * (b.dash > 0 ? 0.9 : 0.3); v.x -= nx * push; v.z -= nz * push; v.spin += (nx * b.vz - nz * b.vx) * 0.06; b.vx -= nx * into * 0.6; b.vz -= nz * into * 0.6; if (b.dash > 0) { ctx.sfx('wood', { rate: 0.8 }); b.dash = 0; } }
      });
    }
    function tickBlocks(dt: number) {
      state.blocks.forEach((k, i) => {
        const v = blockV[i]!, f = Math.exp(-3.2 * dt), X = state.fort.x2 - BLOCK, Z = state.fort.z2 - BLOCK;
        v.x *= f; v.z *= f; v.spin *= f;
        if (Math.abs(v.x) + Math.abs(v.z) < 0.03) v.x = v.z = 0;
        k.x += v.x * dt; k.z += v.z * dt; k.rot += v.spin * dt;
        if (Math.abs(k.x) > X) { k.x = clamp(k.x, -X, X); v.x *= -0.5; }
        if (Math.abs(k.z) > Z) { k.z = clamp(k.z, -Z, Z); v.z *= -0.5; }
        const shove = (x: number, z: number, r: number) => { const dx = k.x - x, dz = k.z - z, d = Math.hypot(dx, dz) || 1; if (d < r) { k.x = x + (dx / d) * r; k.z = z + (dz / d) * r; const into = (v.x * dx + v.z * dz) / d; if (into < 0) { v.x -= (dx / d) * into * 1.4; v.z -= (dz / d) * into * 1.4; } } };
        for (const [x, z] of legs()) shove(x, z, LEG + BLOCK);
        for (let j = 0; j < i; j++) shove(state.blocks[j]!.x, state.blocks[j]!.z, BLOCK * 2);
        if (state.vac) shove(state.vac.x, state.vac.z, VAC + BLOCK);
      });
    }
    function contacts() {
      const list = state.toys;
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const p = list[i]!, q = list[j]!;
        if (p.st === 'out' || q.st === 'out') continue;
        const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1, a = body(p.id), b = body(q.id), reach = BODY * 2 + 0.22 + (a.dash > 0 || b.dash > 0 ? 0.3 : 0);
        if (a.air > 0 || b.air > 0) continue;
        if (d < reach && !ctx.finished) {
          const sp = state.spuds.find((s) => s.st === 'hot' && s.by === p.id), sq = state.spuds.find((s) => s.st === 'hot' && s.by === q.id);
          if (sp && !sq && !(a.safe > 0 && a.from === q.id)) pass(sp, p, q); else if (sq && !sp && !(b.safe > 0 && b.from === p.id)) pass(sq, q, p);
        }
        const over = BODY * 2 - d;
        if (over <= 0) continue;
        const nx = dx / d, nz = dz / d, closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
        p.x -= nx * over / 2; p.z -= nz * over / 2; q.x += nx * over / 2; q.z += nz * over / 2;
        if (closing > 1) { const k = closing * 0.7; a.vx -= nx * k; a.vz -= nz * k; b.vx += nx * k; b.vz += nz * k; if (closing > 7) { ctx.sfx('hit_soft', { vol: 0.7 }); ctx.emit('bump', { a: p.id, b: q.id, x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 }); } }
      }
    }

    function result(): GameResult {
      return {
        scores: Object.fromEntries(state.toys.map((t) => { const b = body(t.id); return [t.id, Math.round((t.st === 'in' ? 1000 : b.outAt) * 100) / 100 + b.passes * 0.001]; })),
        display: Object.fromEntries(state.toys.map((t) => { const k = body(t.id).passes; return [t.id, k === 1 ? '1 hand-off' : `${k} hand-offs`]; })),
        stats: Object.fromEntries(state.toys.map((t) => [t.id, { hits: body(t.id).passes }])),
      };
    }
    function end() {
      state.spuds = [];
      // Clear the floor around the winner for the close-up.
      const w = inside()[0];
      if (w) state.blocks.forEach((k, i) => { const dx = k.x - w.x, dz = k.z - w.z, m = Math.hypot(dx, dz) || 1; if (m < 5) { blockV[i]!.x = (dx / m) * (6 - m) * 5; blockV[i]!.z = (dz / m) * (6 - m) * 5; } });
      ctx.sfx('cheer_big'); ctx.hud({ label: null });
      ctx.finish(result(), { outro: 3.6 });
    }

    // ---- Bots ------------------------------------------------------------------------------------------------------
    function listen(pid: Pid, b: Body, skill: number) {
      const last = b.news.at(-1)?.who ?? b.known;
      const now = state.spuds.map((s) => s.by);
      if (now.length !== last.length || now.some((x, i) => x !== last[i])) b.news.push({ at: ctx.time + (now.includes(pid) ? 0.12 : 0) + rng.range(0.1, 0.28) + (1 - skill) * 1.1, who: now });
      while (b.news.length && ctx.time >= b.news[0]!.at) b.known = b.news.shift()!.who;
    }
    /** Bends a wish direction around table legs, blocks, the vacuum and the wall. */
    function steer(t: Toy, x: number, z: number, out: { x: number; y: number }) {
      let m = Math.hypot(x, z) || 1;
      x /= m; z /= m;
      const dodge = (ox: number, oz: number, r: number) => {
        const dx = ox - t.x, dz = oz - t.z, along = dx * x + dz * z, d = Math.hypot(dx, dz);
        if (along < 0 || d > r + 2.4) return;
        const side = dx * z - dz * x, gap = r + BODY + 0.15 - Math.abs(side);
        if (gap > 0) { const k = (gap / r) * 1.5 * (side >= 0 ? 1 : -1); const px = -z * k, pz = x * k; x += px; z += pz; }
      };
      for (const [lx, lz] of legs()) dodge(lx, lz, LEG);
      for (const k of state.blocks) dodge(k.x, k.z, BLOCK);
      if (state.vac) dodge(state.vac.x + Math.cos(state.vac.dir), state.vac.z + Math.sin(state.vac.dir), VAC + 0.3);
      m = Math.hypot(x, z) || 1;
      out.x = x / m; out.y = z / m;
    }

    return {
      state,
      tick(dt) {
        const f = state.fort;
        f.x2 = approach(f.x2, want[0], dt * 1.7); f.z2 = approach(f.z2, want[1], dt * 0.9);
        for (const t of state.toys) if (t.st === 'in') tickToy(t, body(t.id), dt);
        contacts();
        tickBlocks(dt); tickVac(dt);
        for (const t of state.toys) if (t.st === 'in') { furniture(t, body(t.id)); walls(t, body(t.id)); }
        if (ctx.finished) return;
        for (const a of state.aims) {
          const p = ctx.pad(a.id), s = stick(p), b = body(a.id);
          a.x = clamp(a.x + s.x * 11 * dt, -f.x2, f.x2); a.z = clamp(a.z + s.y * 11 * dt, -f.z2, f.z2);
          b.cd = Math.max(0, b.cd - dt);
          if (p.aDown && b.cd <= 0) { b.cd = TOSS_CD; throwCushion(a); }
          const rdy = b.cd <= 0;
          if (rdy !== a.rdy) { a.rdy = rdy; sofa(a.id); }
        }
        for (const s of state.spuds.slice()) {
          if (s.st !== 'hot') continue;
          const u = fuses.get(s.id)!;
          u.t += dt; s.heat = Math.round(clamp(u.t / u.len, 0, 1) * 200) / 200;
          if (u.t >= u.len) bang(s);
          if (ctx.finished) return;
        }
      },
      bot(pid, out, dt) {
        const t = toy(pid), b = body(pid), skill = ctx.skill(pid), live = inside();
        b.think -= dt;
        listen(pid, b, skill);
        if (t.st === 'out') {
          const a = state.aims.find((x) => x.id === pid);
          if (!a) return;
          if (b.think <= 0) { b.think = rng.range(0.5, 1.2); const prey = state.spuds.length && rng.chance(0.35 + skill * 0.55) ? state.spuds.reduce((a, c) => (c.heat > a.heat ? c : a)).by : rng.pick(live).id, v = toy(prey), q = body(prey); b.tx = v.x + q.vx * 0.6 + rng.gauss() * 1.2; b.tz = v.z + q.vz * 0.6 + rng.gauss() * 1.2; }
          const dx = b.tx - a.x, dz = b.tz - a.z, m = Math.hypot(dx, dz);
          if (m > 0.6) { out.x = dx / m; out.y = dz / m; } else {
            // The clever ones keep their cushion until it is clear who is in trouble.
            const late = state.spuds.some((s) => s.heat > 0.4);
            out.x = out.y = 0; if (a.rdy && rng.chance(late || !open(pid) ? 0.05 : 0.02 * (1 - skill))) out.tapA();
          }
          return;
        }
        if (holds(pid)) {
          if (!b.known.includes(pid)) { out.x *= 0.5; out.y *= 0.5; return; } // still working out what just landed in its paws
          // Chase: somebody close, not the one who just handed it over, and not always the same person.
          if (b.think <= 0 || !b.target || toy(b.target).st === 'out' || holds(b.target)) {
            b.think = rng.range(0.35, 0.9);
            let best: Toy | null = null, bs = 1e9;
            for (const o of live) {
              if (o === t || holds(o.id)) continue;
              const s = Math.hypot(o.x - t.x, o.z - t.z) + (o.id === b.from && b.safe > 0 ? 5 : 0) - (o.id === b.target ? 1.6 : 0) - (o.hurt ? 1.5 : 0) + rng.range(0, 3.6 - skill * 3);
              if (s < bs) { bs = s; best = o; }
            }
            b.target = best?.id ?? null;
          }
          const o = b.target ? toy(b.target) : null;
          if (!o) { out.x = out.y = 0; return; }
          const q = body(o.id), d0 = Math.hypot(o.x - t.x, o.z - t.z), lead = clamp(d0 / 9, 0, 0.6) * skill;
          const ax = clamp(o.x + q.vx * lead, -state.fort.x2 + BODY, state.fort.x2 - BODY), az = clamp(o.z + q.vz * lead, -state.fort.z2 + BODY, state.fort.z2 - BODY);
          steer(t, ax - t.x, az - t.z, out);
          const aim = d0 > 0.1 ? (b.vx * (o.x - t.x) + b.vz * (o.z - t.z)) / d0 : 0;
          if (b.cd <= 0 && d0 < 3.9 && d0 > 1.5 && aim > 4.5 && rng.chance(0.025 + skill * 0.09)) out.tapA();
          return;
        }
        // Run: away from every potato, more so when it is close, and never into a corner if it can be helped.
        const X = state.fort.x2, Z = state.fort.z2;
        let ax = 0, az = 0, near = 99, nx = 0, nz = 0;
        for (const s of state.spuds) {
          const h = toy(s.by);
          if (h === t || !b.known.includes(h.id)) continue;
          const v = body(h.id), px = h.x + v.vx * 0.25 * skill, pz = h.z + v.vz * 0.25 * skill, dx = t.x - px, dz = t.z - pz, d = Math.hypot(dx, dz) || 1;
          if (d < near) { near = d; nx = dx / d; nz = dz / d; }
          const k = (s.st === 'hot' ? 9 : 4) / (d * d) * (1 + s.heat);
          ax += (dx / d) * k; az += (dz / d) * k;
        }
        if (b.think <= 0) {
          b.think = rng.range(0.6, 1.6);
          const a = rng.range(0, TAU);
          b.wx = Math.cos(a) * X * 0.6; b.wz = Math.sin(a) * Z * 0.6;
          b.nerve = rng.range(0.55 + skill * 0.4, 1.4);
        }
        const care = 3.4 + skill * 3;
        if (near > care * b.nerve + 1) {
          // Nobody near: stroll, or tease the holder from a distance.
          const dx = b.wx - t.x, dz = b.wz - t.z, m = Math.hypot(dx, dz);
          if (m < 1) { out.x = out.y = 0; return; }
          steer(t, dx / m + ax * 2, dz / m + az * 2, out);
          out.x *= 0.75; out.y *= 0.75;
          return;
        }
        const wall = (p: number, L: number) => { const g = L - Math.abs(p); return g < 2.6 ? -Math.sign(p) * (2.6 - g) * 0.42 : 0; };
        const am = Math.hypot(ax, az) || 1;
        // Sidestep along the wall toward the open side instead of running into it.
        const turn = b.taste < 0.5 ? 1 : -1, cx = -t.x / X, cz = -t.z / Z, side = Math.sign(-nz * cx + nx * cz) || turn, slip = near < 3 ? 0.55 : 0.25;
        steer(t, ax / am + wall(t.x, X) - nz * side * slip + cx * 0.15, az / am + wall(t.z, Z) + nx * side * slip + cz * 0.15, out);
        if (b.cd <= 0 && near < 2.9 && rng.chance(0.01 + skill * 0.05)) out.tapA();
      },
      timeout: result,
    };
  },
});
