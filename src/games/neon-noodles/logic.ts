import { defineLogic, type ControllerSpec, type GameResult, type Pid } from '@/shared/types';
import { approach, clamp, stick, TAU, wrapAngle } from '@/shared/math';

/** The sign's frame at full size. */
export const BOARD = { x: 60, y: 128, w: 1800, h: 892 };
/** How far the frame has moved in on each side at the very end of a round. Nobody fits in there for long. */
export const SQUEEZE = { x: 620, y: 292 };
export const ROUNDS = 3;
/** Half the thickness of a noodle. */
export const radiusFor = (n: number) => (n <= 4 ? 12 : n <= 6 ? 11 : 10);
export const KINDS = ['thin', 'fast', 'slurp', 'wrap', 'mirror'] as const;
export type Kind = (typeof KINDS)[number];

const CELL = 5, COLS = Math.ceil(1920 / CELL), ROWS = Math.ceil(1080 / CELL);
const TURN = 3, SAMPLE = 5, KEY_SEC = 1.5;
const READY = 1.8, LAP = 2.4, ROUND_MAX = 25, SQUEEZE_SEC = 14;
/** Chopsticks keep this much room between each other. */
const ELBOW = 92;
const ITEM_R = 40, LASTS = { thin: 6, fast: 3.4, wrap: 6, mirror: 2.8, spicy: 1.7 };

export interface Head {
  id: Pid; x: number; y: number; rot: number;
  /** on = playing, off = this light is out */
  st: 'on' | 'off';
  thin: boolean; fast: boolean; mirror: boolean;
  /** Between two pieces of noodle. */
  gap: boolean;
  tp: number;
}
export interface Item { id: number; kind: Kind; x: number; y: number }
export interface State {
  round: number;
  phase: 'ready' | 'run' | 'lap';
  heads: Head[];
  /** 0 = full board, 1 = tightest */
  inset: { prog: number };
  wrap: boolean;
  items: Item[];
  /** Whoever is out moves a pair of chopsticks along the top. */
  sticks: { id: Pid; x: number }[];
  chilis: { id: number; x: number; y: number; by: Pid }[];
  /**
   * Everything drawn so far, for screens that join late: five characters per point, refreshed every few seconds.
   * Screens that were there from the start use the `t` events. `v` goes up whenever the board is wiped.
   */
  trail: { v: number; p: Record<Pid, string> };
  /** What came since that record, so that nobody has to steer around tubes they cannot see. */
  fresh: Record<Pid, string>;
}

/** The playable rectangle for a given squeeze. */
export function frameOf(prog: number) {
  const dx = SQUEEZE.x * prog, dy = SQUEEZE.y * prog;
  return { x0: BOARD.x + dx, y0: BOARD.y + dy, x1: BOARD.x + BOARD.w - dx, y1: BOARD.y + BOARD.h - dy };
}

/** pen: 0 = start of a new piece, 1 = normal noodle up to here, 2 = thin noodle up to here */
export type Pen = 0 | 1 | 2;
const pack = (pen: Pen, x: number, y: number) => pen + clamp(Math.round(x / 2), 0, 1295).toString(36).padStart(2, '0') + clamp(Math.round(y / 2), 0, 1295).toString(36).padStart(2, '0');
export function unpack(s: string, each: (pen: Pen, x: number, y: number) => void) {
  for (let i = 0; i < s.length; i += 5) each(+s[i]! as Pen, parseInt(s.slice(i + 1, i + 3), 36) * 2, parseInt(s.slice(i + 3, i + 5), 36) * 2);
}

type Crash = [head: Head, how: 'wall' | 'noodle', by: Pid | null];

interface Body {
  pts: number; alive: number; caught: number; threads: number; crashes: number;
  steer: number; thin: number; fast: number; spicy: number; mirror: number;
  gapIn: number; gapFor: number; gx: number; gy: number; graze: number; pen: boolean;
  log: string; cool: number;
  think: number; want: number; bias: number; lazy: number;
}

const STEER: ControllerSpec = { kind: 'pad', stick: 'x', buttons: [] };
const MIRROR: ControllerSpec = { kind: 'pad', stick: 'x', buttons: [], title: 'Left is right, right is left' };
const CHILI: ControllerSpec = { kind: 'pad', stick: 'x', buttons: [{ id: 'a', label: 'DROP CHILI', color: '#ff5a36' }], title: 'You are the chopsticks now' };

export default defineLogic<State>({
  create(ctx) {
    // With a full table the frame comes in earlier, so whoever bites first is not out for long.
    const n = ctx.players.length, SQUEEZE_AT = n > 6 ? 6 : n > 4 ? 8.5 : 10, R = radiusFor(n), SPEED = n <= 4 ? 205 : n <= 6 ? 192 : 180;
    const owner = new Uint8Array(COLS * ROWS), stamp = new Uint32Array(COLS * ROWS);
    const slotOf = new Map(ctx.ids.map((id, i) => [id, i]));
    const state: State = { round: 1, phase: 'ready', heads: ctx.players.map((p) => ({ id: p.id, x: 0, y: 0, rot: 0, st: 'on', thin: false, fast: false, mirror: false, gap: false, tp: 0 })), inset: { prog: 0 }, wrap: false, items: [], sticks: [], chilis: [], trail: { v: 0, p: {} }, fresh: {} };
    const bodies = new Map<Pid, Body>(ctx.ids.map((id) => [id, { pts: 0, alive: 0, caught: 0, threads: 0, crashes: 0, steer: 0, thin: 0, fast: 0, spicy: 0, mirror: 0, gapIn: 0, gapFor: 0, gx: 0, gy: 0, graze: 0, pen: false, log: '', cool: 0, think: 0, want: 0, bias: 0, lazy: 0 }]));
    let gaps: { by: Pid; x0: number; y0: number; x1: number; y1: number; used: Pid[] }[] = [];
    let clock = 0, ticks = 0, itemIn = 0, ids = 1, wrapFor = 0, keyIn = KEY_SEC, lastKind: Kind | null = null;
    const body = (id: Pid) => bodies.get(id)!;
    /** Every round starts gently and picks up; later rounds start faster. */
    const pace = () => SPEED * (0.72 + 0.3 * Math.min(1, clock / 13)) * (1 + (state.round - 1) * 0.07);
    const living = () => state.heads.filter((h) => h.st === 'on');
    const worth = () => (state.round === ROUNDS ? 2 : 1);

    const hud = () => ctx.hud({ scores: Object.fromEntries(ctx.ids.map((id) => [id, body(id).pts])), out: state.heads.filter((h) => h.st === 'off').map((h) => h.id), label: state.round === ROUNDS ? 'Last round x2' : `Round ${state.round}/${ROUNDS}` });

    function wipe() { owner.fill(0); stamp.fill(0); gaps = []; for (const b of bodies.values()) { b.log = ''; b.pen = false; } state.trail = { v: state.trail.v + 1, p: {} }; state.fresh = {}; }

    /** Everybody on an oval, looking the way they will go, in a new order every round. */
    function deal() {
      const order = ctx.rng.shuffle([...state.heads]), turn = ctx.rng.range(0, TAU);
      order.forEach((h, i) => {
        const a = turn + (i / n) * TAU, b = body(h.id);
        h.x = 960 + Math.cos(a) * 560; h.y = 574 + Math.sin(a) * 285; h.rot = wrapAngle(Math.atan2(Math.cos(a) * 285, -Math.sin(a) * 560));
        Object.assign(h, { st: 'on', thin: false, fast: false, mirror: false, gap: false, tp: h.tp + 1 });
        Object.assign(b, { steer: 0, thin: 0, fast: 0, spicy: 0, mirror: 0, gapIn: ctx.rng.range(1.2, 2.6), gapFor: 0, want: 0, think: 0, bias: ctx.rng.range(-1, 1), lazy: 0 });
      });
      state.inset.prog = 0; state.wrap = false; state.items = []; state.sticks = []; state.chilis = []; state.phase = 'ready';
      clock = 0; itemIn = 1; wrapFor = 0;
      wipe(); ctx.control('all', STEER);
    }
    deal(); hud(); ctx.hud({ timer: Math.ceil(ROUND_MAX) });

    /** Records a point of the noodle for the screens. */
    let batch: number[] = [];
    function point(h: Head, pen: Pen) { body(h.id).log += pack(pen, h.x, h.y); batch.push(slotOf.get(h.id)!, pen, Math.round(h.x), Math.round(h.y)); }
    const flush = () => {
      if (!batch.length) return;
      ctx.emit('t', { v: state.trail.v, a: batch }); batch = [];
      state.fresh = Object.fromEntries(ctx.ids.map((id) => [id, body(id).log.slice(state.trail.p[id]?.length ?? 0)]));
    };

    const cellAt = (x: number, y: number) => (x < 0 || y < 0 || x >= 1920 || y >= 1080 ? -1 : Math.floor(y / CELL) * COLS + Math.floor(x / CELL));
    function fill(x: number, y: number, r: number, who: number) {
      const c0 = Math.floor((x - r) / CELL), c1 = Math.floor((x + r) / CELL), r0 = Math.floor((y - r) / CELL), r1 = Math.floor((y + r) / CELL);
      for (let j = Math.max(0, r0); j <= Math.min(ROWS - 1, r1); j++) for (let i = Math.max(0, c0); i <= Math.min(COLS - 1, c1); i++) {
        const dx = (i + 0.5) * CELL - x, dy = (j + 0.5) * CELL - y;
        if (dx * dx + dy * dy <= r * r) { const k = j * COLS + i; owner[k] = who; stamp[k] = ticks; }
      }
    }
    /** Is there noodle at this spot? The own neck does not count. */
    function blocked(x: number, y: number, me: number, neck: number): boolean {
      const k = cellAt(x, y); if (k < 0) return false;
      const o = owner[k]!; return o > 0 && (o !== me || ticks - stamp[k]! > neck);
    }

    function score(id: Pid, pts: number) { body(id).pts += pts; }

    /** Only lit noodles are solid: as soon as somebody is out, theirs goes dark and comes off the wall. */
    function unplug(id: Pid) {
      const me = slotOf.get(id)! + 1;
      for (let k = 0; k < owner.length; k++) if (owner[k] === me) owner[k] = 0;
      gaps = gaps.filter((q) => q.by !== id); body(id).log = ''; body(id).pen = false;
    }

    /** Everybody who crashed in this tick goes out together, so nobody wins by being checked second. */
    function crash(dead: Crash[]) {
      for (const [h] of dead) { h.st = 'off'; h.thin = h.fast = h.mirror = false; if (body(h.id).pen) point(h, 1); }
      flush();
      const rest = living();
      for (const [h, how, by] of dead) {
        const b = body(h.id); b.crashes++;
        // Whoever owns the noodle in question gets a bit extra for it.
        const cook = by && by !== h.id ? rest.find((q) => q.id === by) : undefined;
        ctx.emit('crash', { id: h.id, x: h.x, y: h.y, how: by === h.id ? 'self' : how, by: cook?.id ?? null, n: worth(), last: rest.length < 2 }); ctx.sfx('zap'); ctx.sfx('glass_break', { vol: 0.6 }); ctx.buzz(h.id, 'lose');
        if (cook) { score(cook.id, worth()); body(cook.id).caught++; ctx.buzz(cook.id, 'win'); }
        for (const q of rest) { score(q.id, worth()); ctx.emit('pts', { id: q.id, n: worth() }); }
        unplug(h.id);
        state.sticks.push({ id: h.id, x: clamp(h.x, 200, 1720) }); b.cool = 1.2; ctx.control(h.id, CHILI);
      }
      hud();
      if (rest.length <= 1) lap(rest[0] ?? null);
    }

    function lap(winner: Head | null) {
      state.phase = 'lap'; clock = 0; state.items = []; state.chilis = []; flush();
      ctx.emit('lap', { id: winner?.id ?? null, round: state.round });
      if (state.round < ROUNDS) ctx.sfx(winner ? 'fanfare_small' : 'aww', { vol: 0.7 });
    }

    const result = (): GameResult => ({
      scores: Object.fromEntries(ctx.ids.map((id) => [id, body(id).pts + body(id).alive * 1e-3])),
      display: Object.fromEntries(ctx.ids.map((id) => [id, body(id).pts === 1 ? '1 point' : `${body(id).pts} points`])),
      stats: Object.fromEntries(ctx.ids.map((id) => { const b = body(id); return [id, { hits: b.caught, correct: b.threads, falls: b.crashes }]; })),
    });

    function use(h: Head, kind: Kind) {
      const b = body(h.id);
      ctx.emit('take', { id: h.id, kind, x: h.x, y: h.y }); ctx.buzz(h.id, 'tick');
      if (kind === 'thin') { b.thin = LASTS.thin; h.thin = true; ctx.sfx('powerup'); }
      else if (kind === 'fast') { b.fast = LASTS.fast; h.fast = true; ctx.sfx('boost'); }
      else if (kind === 'wrap') { wrapFor = LASTS.wrap; state.wrap = true; ctx.sfx('teleport'); }
      else if (kind === 'mirror') { ctx.sfx('powerdown'); for (const q of living()) if (q !== h) { body(q.id).mirror = LASTS.mirror; q.mirror = true; ctx.control(q.id, MIRROR); ctx.buzz(q.id, 'hit'); } }
      else {
        flush(); wipe(); for (const q of living()) if (!q.gap) { point(q, 0); body(q.id).pen = true; }
        ctx.emit('slurp', { id: h.id }); ctx.sfx('slurp'); ctx.sfx('whoosh_big', { vol: 0.5 });
      }
    }

    function offer() {
      const f = frameOf(Math.min(1, state.inset.prog + 0.25)), heads = living();
      for (let tries = 0; tries < 14; tries++) {
        const x = ctx.rng.range(f.x0 + 90, f.x1 - 90), y = ctx.rng.range(f.y0 + 80, f.y1 - 80);
        if (heads.some((h) => Math.hypot(h.x - x, h.y - y) < 190) || state.items.some((q) => Math.hypot(q.x - x, q.y - y) < 170)) continue;
        // A slurp only makes sense once there is something to eat.
        const kind = ctx.rng.pick(KINDS.filter((k) => k !== lastKind && (k !== 'slurp' || clock > 6) && (k !== 'wrap' || !state.wrap)));
        lastKind = kind; state.items.push({ id: ids++, kind, x: Math.round(x), y: Math.round(y) }); ctx.sfx('ding', { vol: 0.35 }); return;
      }
    }

    function steer(h: Head, dt: number) {
      const b = body(h.id), was = [h.x, h.y] as const;
      const raw = stick(ctx.pad(h.id)).x * (b.mirror > 0 ? -1 : 1);
      b.steer = approach(b.steer, raw, 14 * dt);
      const hot = b.spicy > 0 ? 1.75 : b.fast > 0 ? 1.5 : 1, v = pace() * hot;
      h.rot = wrapAngle(h.rot + b.steer * TURN * Math.sqrt(hot) * dt);
      h.x += Math.cos(h.rot) * v * dt; h.y += Math.sin(h.rot) * v * dt;
      if (b.thin > 0 && (b.thin -= dt) <= 0) h.thin = false;
      if (b.fast > 0) b.fast -= dt; if (b.spicy > 0) b.spicy -= dt; h.fast = b.fast > 0 || b.spicy > 0;
      if (b.mirror > 0 && (b.mirror -= dt) <= 0) { h.mirror = false; ctx.control(h.id, STEER); }

      const f = frameOf(state.inset.prog), r = h.thin ? R * 0.5 : R;
      if (state.wrap) {
        const w = f.x1 - f.x0, t = f.y1 - f.y0, nx = h.x < f.x0 ? w : h.x > f.x1 ? -w : 0, ny = h.y < f.y0 ? t : h.y > f.y1 ? -t : 0;
        if (nx || ny) { if (b.pen) { point(h, h.thin ? 2 : 1); b.pen = false; } h.x += nx; h.y += ny; h.tp++; ctx.sfx('whoosh', { vol: 0.4 }); }
      }

      // Every few seconds the cook lets go for a moment and leaves a gap.
      if (h.gap) {
        b.gapFor -= dt;
        if (b.gapFor <= 0) { h.gap = false; b.gapIn = ctx.rng.range(2, 3.4); const d = Math.hypot(h.x - b.gx, h.y - b.gy); if (d < 160) gaps.push({ by: h.id, x0: b.gx, y0: b.gy, x1: h.x, y1: h.y, used: [] }); }
      } else if ((b.gapIn -= dt) <= 0) { h.gap = true; b.gapFor = (R * 2 + 62) / v; if (b.pen) { point(h, h.thin ? 2 : 1); b.pen = false; } b.gx = h.x; b.gy = h.y; }
      return { h, b, was, f, r };
    }

    function run(dt: number) {
      clock += dt; ticks++;
      if (clock > SQUEEZE_AT) { if (state.inset.prog === 0) { ctx.emit('squeeze'); ctx.sfx('alarm', { vol: 0.5 }); } state.inset.prog = Math.min(1, (clock - SQUEEZE_AT) / SQUEEZE_SEC); }
      if (wrapFor > 0 && (wrapFor -= dt) <= 0) { state.wrap = false; ctx.sfx('ui_lock', { vol: 0.6 }); }
      if ((itemIn -= dt) <= 0) { itemIn = ctx.rng.range(1.3, 2.2); if (state.items.length < 5) offer(); }
      const f0 = frameOf(state.inset.prog); state.items = state.items.some((q) => q.x < f0.x0 + 30 || q.x > f0.x1 - 30 || q.y < f0.y0 + 30 || q.y > f0.y1 - 30) ? state.items.filter((q) => q.x >= f0.x0 + 30 && q.x <= f0.x1 - 30 && q.y >= f0.y0 + 30 && q.y <= f0.y1 - 30) : state.items;

      const moved = living().map((h) => steer(h, dt)), dead: Crash[] = [];
      for (const { h, b, was, f, r } of moved) {
        const me = slotOf.get(h.id)! + 1, neck = Math.ceil(((R * 2.6 + 10) / pace()) * 60);
        if (!state.wrap && (h.x < f.x0 + r || h.x > f.x1 - r || h.y < f.y0 + r || h.y > f.y1 - r)) { dead.push([h, 'wall', null]); continue; }
        const hit = (a: number, d: number) => blocked(h.x + Math.cos(h.rot + a) * d, h.y + Math.sin(h.rot + a) * d, me, neck);
        const at = hit(0, r - 1) ? [0, r - 1] as const : hit(0.85, r - 2) ? [0.85, r - 2] as const : hit(-0.85, r - 2) ? [-0.85, r - 2] as const : null;
        if (at) { dead.push([h, 'noodle', ctx.ids[owner[cellAt(h.x + Math.cos(h.rot + at[0]) * at[1], h.y + Math.sin(h.rot + at[0]) * at[1])]! - 1] ?? null]); continue; }
        b.alive += dt; b.graze -= dt;
        if (b.graze <= 0 && (hit(1.57, r + 9) || hit(-1.57, r + 9))) { b.graze = 0.22; ctx.emit('graze', { id: h.id, x: h.x, y: h.y }); ctx.sfx('sparkle', { vol: 0.18 }); }
        // Slipping through somebody's gap is worth a point.
        for (const q of gaps) if (q.by !== h.id && !q.used.includes(h.id) && crosses(was[0], was[1], h.x, h.y, q.x0, q.y0, q.x1, q.y1)) {
          q.used.push(h.id); b.threads++; score(h.id, worth()); ctx.emit('thread', { id: h.id, x: h.x, y: h.y, n: worth() }); ctx.sfx('combo3'); ctx.buzz(h.id, 'win'); hud();
        }
        const item = state.items.findIndex((q) => Math.hypot(q.x - h.x, q.y - h.y) < ITEM_R + r);
        if (item >= 0) { const [q] = state.items.splice(item, 1); use(h, q!.kind); }
      }
      for (const { h, b, r } of moved) if (!dead.some(([q]) => q === h) && !h.gap) {
        fill(h.x, h.y, r, slotOf.get(h.id)! + 1);
        if (!b.pen) { point(h, 0); b.pen = true; } else if (ticks % SAMPLE === 0) point(h, h.thin ? 2 : 1);
      }
      if (ticks % SAMPLE === 0) flush();
      if (dead.length) crash(dead);
      if (state.phase !== 'run') return;

      for (const s of state.sticks) {
        const b = body(s.id), pad = ctx.pad(s.id); b.cool -= dt;
        s.x += stick(pad).x * 900 * dt;
        // No crossing chopsticks: they push each other aside.
        for (const q of state.sticks) { const d = s.x - q.x, by = ELBOW - Math.abs(d); if (q !== s && by > 0) { const push = Math.min(by, 700 * dt) * (d > 0 || (d === 0 && s.id > q.id) ? 0.5 : -0.5); s.x += push; q.x -= push; } }
        s.x = clamp(s.x, 90, 1830);
        if (pad.aDown && b.cool <= 0) { b.cool = 2.6; state.chilis.push({ id: ids++, x: s.x, y: 150, by: s.id }); ctx.sfx('drop', { vol: 0.6 }); }
      }
      for (let i = state.chilis.length - 1; i >= 0; i--) {
        const q = state.chilis[i]!; q.y += 640 * dt;
        const h = living().find((o) => Math.hypot(o.x - q.x, o.y - q.y) < 52);
        if (h) { body(h.id).spicy = LASTS.spicy; h.fast = true; ctx.emit('spicy', { id: h.id, x: q.x, y: q.y, by: q.by }); ctx.sfx('burn'); ctx.buzz(h.id, 'hit'); }
        if (h || q.y > 1060) state.chilis.splice(i, 1);
      }
      if ((keyIn -= dt) <= 0) { keyIn = KEY_SEC; flush(); state.trail = { v: state.trail.v, p: Object.fromEntries(ctx.ids.map((id) => [id, body(id).log])) }; state.fresh = {}; }
      ctx.hud({ timer: Math.max(0, Math.ceil(ROUND_MAX - clock)) });
      // Time: whoever is still lit shares the round.
      if (clock >= ROUND_MAX) lap(living().length === 1 ? living()[0]! : null);
    }

    return {
      state,
      tick(dt) {
        if (state.phase === 'run') { run(dt); return; }
        clock += dt;
        if (state.phase === 'ready') { if (clock >= READY) { state.phase = 'run'; clock = 0; ctx.emit('go'); ctx.sfx('laser_charge', { vol: 0.4 }); } return; }
        // Lap of honour: whoever is left keeps drawing, nothing can hurt them.
        if (ctx.finished) return;
        if (state.round === ROUNDS) { if (clock > 0.7) ctx.finish(result(), { outro: 4 }); return; }
        if (clock >= LAP) { state.round++; deal(); hud(); ctx.hud({ timer: Math.ceil(ROUND_MAX) }); ctx.emit('deal', { round: state.round }); ctx.sfx('tv_on', { vol: 0.5 }); }
      },
      timeout: result,
      bot(pid, pad, dt) {
        const h = state.heads.find((q) => q.id === pid)!, b = body(pid), skill = ctx.skill(pid);
        pad.a = false;
        if (h.st === 'off') {
          const s = state.sticks.find((q) => q.id === pid), prey = living()[(slotOf.get(pid)! + Math.floor(clock / 3)) % Math.max(1, living().length)];
          if (!s || !prey) { pad.x = 0; return; }
          const fall = (prey.y - 150) / 640, aim = prey.x + Math.cos(prey.rot) * pace() * fall + b.bias * 60;
          pad.x = clamp((aim - s.x) / 160, -1, 1); pad.a = Math.abs(aim - s.x) < 40 && b.cool <= -0.3;
          return;
        }
        b.think -= dt; b.lazy -= dt;
        if (b.think <= 0 && b.lazy <= 0) {
          b.think = 0.08 + (1 - skill) * 0.1;
          if (ctx.rng.chance((1 - skill) ** 2 * 0.03)) b.lazy = ctx.rng.range(0.12, 0.4);
          b.want = plan(h, b, skill) * (b.mirror > 0 && ctx.rng.chance(0.75 + skill * 0.25) ? -1 : 1);
        }
        pad.x = approach(pad.x, b.want, 9 * dt);
      },
    };

    /** Tries a handful of bends and takes the roomiest one, with a taste for toppings and for cutting people off. */
    function plan(h: Head, b: Body, skill: number): number {
      const me = slotOf.get(h.id)! + 1, f = frameOf(Math.min(1, state.inset.prog + 0.08)), reach = 330 + skill * 190, v = pace() * (h.fast ? 1.5 : 1);
      let best = 0, bestScore = -1e9;
      const goal = [...state.items].map((q) => ({ x: q.x, y: q.y, d: Math.hypot(q.x - h.x, q.y - h.y) })).filter((q) => q.d < 420).sort((p, q) => p.d - q.d)[0];
      const rival = living().filter((q) => q !== h).map((q) => ({ x: q.x + Math.cos(q.rot) * 170, y: q.y + Math.sin(q.rot) * 170, d: Math.hypot(q.x - h.x, q.y - h.y) })).filter((q) => q.d < 330).sort((p, q) => p.d - q.d)[0];
      const others = living().filter((q) => q !== h && Math.hypot(q.x - h.x, q.y - h.y) < 560).map((q) => ({ x: q.x, y: q.y, vx: Math.cos(q.rot) * pace(), vy: Math.sin(q.rot) * pace() }));
      const near = (R * 2 + 14) ** 2, side = R + 5;
      for (const turn of [0, -0.45, 0.45, -1, 1]) for (const hold of turn ? [0.3, 0.7, 1.4] : [0]) {
        let x = h.x, y = h.y, a = h.rot, free = 0, wheel = b.steer; const step = 14, tick = step / v;
        for (let d = step; d <= reach; d += step) {
          // The stick needs a moment to come round, so plan with that.
          wheel = approach(wheel, d / v < hold ? turn : 0, 6 * tick); a += wheel * TURN * tick;
          const cx = Math.cos(a), cy = Math.sin(a); x += cx * step; y += cy * step;
          if (!state.wrap && (x < f.x0 + R + 6 || x > f.x1 - R - 6 || y < f.y0 + R + 6 || y > f.y1 - R - 6)) break;
          const sx = -cy * side, sy = cx * side;
          if (blocked(x, y, me, 16) || blocked(x + sx, y + sy, me, 16) || blocked(x - sx, y - sy, me, 16)) break;
          // Where the others are about to be is as solid as where they were.
          const t = d / v; let met = false;
          for (const q of others) { for (let u = t; u > t - 0.45 && u >= 0; u -= 0.22) { const ox = q.x + q.vx * u - x, oy = q.y + q.vy * u - y; if (ox * ox + oy * oy < near) { met = true; break; } } if (met) break; }
          if (met) break;
          free = d;
        }
        let s = Math.min(free, reach) * 1.0 + ctx.rng.range(0, 12 + (1 - skill) * 110) - Math.abs(turn) * 12 + turn * b.bias * 10;
        // From the far end, is there still a way on?
        if (free > reach - step) { let open = 0; for (const o of [-1.2, -0.6, 0, 0.6, 1.2]) { let k = 1; while (k < 7 && !blocked(x + Math.cos(a + o) * k * 30, y + Math.sin(a + o) * k * 30, me, 16) && inside(f, x + Math.cos(a + o) * k * 30, y + Math.sin(a + o) * k * 30)) k++; open = Math.max(open, k); } s += open * 18; }
        if (free > 170) {
          if (goal) s += 150 * Math.cos(wrapAngle(Math.atan2(goal.y - h.y - Math.sin(h.rot) * 40, goal.x - h.x - Math.cos(h.rot) * 40) - (h.rot + turn * Math.min(hold, 0.7) * TURN))) * (goal.d < 260 ? 1.2 : 0.8);
          if (rival) s += (40 + skill * 40) * Math.cos(wrapAngle(Math.atan2(rival.y - h.y, rival.x - h.x) - a));
        }
        if (s > bestScore) { bestScore = s; best = turn; }
      }
      return best;
    }
  },
});

const inside = (f: ReturnType<typeof frameOf>, x: number, y: number) => x > f.x0 + 16 && x < f.x1 - 16 && y > f.y0 + 16 && y < f.y1 - 16;

/** Do two short lines cross? */
function crosses(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): boolean {
  const side = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
  return side(ax, ay, bx, by, cx, cy) * side(ax, ay, bx, by, dx, dy) < 0 && side(cx, cy, dx, dy, ax, ay) * side(cx, cy, dx, dy, bx, by) < 0;
}
