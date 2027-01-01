/**
 * Runs one minigame: fixed 60 Hz steps, input latching, bots, timers, validation, results.
 * Used unchanged by the server, the headless tests and the browser harness.
 */
import type {
  Action, BotPad, ControllerSpec, GameCtx, GameLogic, GameMeta, GameResult, GameRun, HudState, Pad, Pid, PlayerInfo, Timer,
} from './types';
import type { SfxName } from './sounds';
import { createRng } from './rng';
import { clamp } from './math';
import { readNumber } from './number';
import { bitOf } from './pads';

export const STEP = 1 / 60;
export const COUNTDOWN_SEC = 3.6;
/** "GO!" stands in the middle of the picture until this much game time has passed. A banner that comes earlier, even from create(), waits. */
const GO_GONE = 0.8;
/** How long the closing banner stays: read at a glance, and gone before the winner has done anything. */
const FINISH_SEC = 1.4;

/** Everything a game pushes outward besides its state. */
export type GameEvent =
  | { e: 'fx'; name: string; data?: unknown }
  | { e: 'sfx'; name: SfxName; vol?: number; rate?: number; pan?: number }
  /** `kind: 'finish'` closes the game. It hangs under the score strip, clear of the winner; all others stand in the middle of the picture. */
  | { e: 'banner'; text: string; sub?: string; color?: string; sec: number; kind?: 'finish' };

export interface RunnerHooks {
  control(pid: Pid, spec: ControllerSpec): void;
  event(ev: GameEvent): void;
  buzz(pid: Pid, pattern: 'tick' | 'hit' | 'win' | 'lose' | number[]): void;
}

export interface RunnerOptions {
  meta: GameMeta;
  logic: GameLogic;
  players: PlayerInfo[];
  teams: Pid[][];
  solo: Pid | null;
  seed: number;
  hooks: RunnerHooks;
  /** Called with any exception thrown by game code. The runner carries on. */
  onError?: (err: unknown, where: string) => void;
  /** Everything players type passes through this before a game sees it. An empty result counts as nothing sent. */
  clean?: (text: string) => string;
  /** See GameCtx.patience. */
  patience?: number;
  /** See GameCtx.stock. Practice gets every fourth piece, the show after it the others; `by` shifts which these are and has to be the same for both. Without it a run draws from everything. */
  stock?: { part: 'practice' | 'show'; by: number };
}

class PadState implements Pad, BotPad {
  x = 0; y = 0; a = false; b = false; c = false; d = false;
  aDown = false; bDown = false; cDown = false; dDown = false; aUp = false; bUp = false;
  taps = 0; aAt = -1; bAt = -1;
  // latched since the last tick
  downs = 0; ups = 0; pending = 0; mask = 0;
  altSide = 0;
  act: (action: Action) => void = () => {};

  tapA() { this.downs |= 1; this.pending++; }
  tapB() { this.downs |= 2; this.pending++; }

  /** Turn latched input into this tick's view. */
  latch() {
    this.aDown = (this.downs & 1) !== 0; this.bDown = (this.downs & 2) !== 0;
    this.cDown = (this.downs & 4) !== 0; this.dDown = (this.downs & 8) !== 0;
    this.aUp = (this.ups & 1) !== 0; this.bUp = (this.ups & 2) !== 0;
    this.taps = this.pending;
    // A tap that started and ended between two ticks still counts as held for one tick.
    this.a = (this.mask & 1) !== 0 || this.aDown; this.b = (this.mask & 2) !== 0 || this.bDown;
    this.c = (this.mask & 4) !== 0 || this.cDown; this.d = (this.mask & 8) !== 0 || this.dDown;
    this.downs = 0; this.ups = 0; this.pending = 0;
  }
}

interface TimerEntry extends Timer { at: number; every: number; fn: () => void; dead: boolean }

export type RunnerPhase = 'ready' | 'run' | 'outro' | 'done';

export class GameRunner {
  phase: RunnerPhase = 'ready';
  time = 0;
  result: GameResult | null = null;
  run!: GameRun;
  readonly ctx: GameCtx;
  readonly specs = new Map<Pid, ControllerSpec>();
  private specText = new Map<Pid, string>();
  private pads = new Map<Pid, PadState>();
  private autos = new Set<Pid>();
  private skills = new Map<Pid, number>();
  private timers: TimerEntry[] = [];
  private outroLeft = 0;
  private hudState: HudState = {};
  /** The banner that came too early, and from when on they are shown at once. */
  private early: Extract<GameEvent, { e: 'banner' }> | null = null;
  private readonly bannersFrom: number;
  private errors = 0;
  private readonly opts: RunnerOptions;

  constructor(opts: RunnerOptions) {
    this.opts = opts;
    const { meta, players, teams, solo, hooks } = opts;
    this.bannersFrom = meta.countdown === false ? 0 : GO_GONE;
    const byId = new Map(players.map((p) => [p.id, p]));
    const teamIndex = new Map<Pid, number>();
    teams.forEach((t, i) => t.forEach((pid) => teamIndex.set(pid, i)));
    const skillRng = createRng(opts.seed ^ 0x51f15e);
    for (const p of players) {
      const pad = new PadState();
      pad.act = (action) => this.action(p.id, action);
      this.pads.set(p.id, pad);
      if (p.bot) this.autos.add(p.id);
      this.skills.set(p.id, clamp(0.55 + skillRng.gauss() * 0.16, 0.2, 0.95));
    }
    const list = (who: Pid | Pid[] | 'all') => (who === 'all' ? players.map((p) => p.id) : Array.isArray(who) ? who : [who]);
    const self = this;
    this.ctx = {
      meta, players, teams, solo,
      ids: players.map((p) => p.id),
      player: (pid) => byId.get(pid)!,
      teamOf: (pid) => teamIndex.get(pid) ?? 0,
      rng: createRng(opts.seed),
      get time() { return self.time; },
      get finished() { return self.result !== null; },
      pad: (pid) => self.pads.get(pid)!,
      stock: (items, kind) => (opts.stock ? share(items, kind, opts.stock) : items),
      control(who, spec) {
        for (const pid of list(who)) {
          if (!byId.has(pid)) continue;
          const text = JSON.stringify(spec);
          if (self.specText.get(pid) === text) continue;
          const before = self.specs.get(pid);
          self.specText.set(pid, text);
          self.specs.set(pid, spec);
          // A different widget starts from neutral so a held stick does not leak into it.
          if (before && before.kind !== spec.kind) self.releasePad(pid);
          hooks.control(pid, spec);
        }
      },
      emit: (name, data) => hooks.event({ e: 'fx', name, data }),
      sfx: (name, o) => hooks.event({ e: 'sfx', name, ...o }),
      buzz: (who, pattern = 'tick') => { for (const pid of list(who)) if (byId.has(pid) && !self.autos.has(pid)) hooks.buzz(pid, pattern); },
      banner(text, o) {
        const ev = { e: 'banner' as const, text, sub: o?.sub, color: o?.color, sec: o?.sec ?? 1.4 };
        if (self.phase === 'ready' || self.time < self.bannersFrom) self.early = ev; else hooks.event(ev);
      },
      hud(patch) {
        Object.assign(self.hudState, patch);
        // Nobody sees more than whole seconds and a thin bar; every other digit would only be sent.
        if (typeof patch.timer === 'number') self.hudState.timer = Math.round(patch.timer * 10) / 10;
        if (self.result) self.hudState.timer = null; // see finish()
      },
      after: (sec, fn) => self.addTimer(sec, 0, fn),
      every: (sec, fn) => self.addTimer(sec, sec, fn),
      finish(result, o) {
        if (self.result) return;
        for (const pid of this.ids) {
          const v = result.scores[pid];
          if (typeof v !== 'number' || !Number.isFinite(v)) result.scores[pid] = 0;
        }
        // Most games write "12 points" and never think of the evening that ends with one.
        for (const [pid, text] of Object.entries(result.display ?? {})) result.display![pid] = text.replace(/^1 (pt|point|hit|coin|ticket|letter|biscuit)s\b/, '1 $1');
        self.result = result;
        // Marked as well as dropped: finish() is often called from a timer, while others due on the same tick are still queued.
        for (const t of self.timers) t.dead = true;
        self.timers.length = 0;
        self.outroLeft = o?.outro ?? 2.5;
        if (self.phase !== 'done') self.phase = 'outro';
        // A clock that stands still, mostly at a red 0, only takes eyes off the winner. Scores stay.
        self.hudState.timer = null;
        self.early = null;
        const banner = o?.banner ?? 'FINISH!';
        if (banner) hooks.event({ e: 'banner', text: banner, sec: FINISH_SEC, kind: 'finish' });
        // Views get this without the game asking, so every game can stage its winner.
        const best = Math.max(...this.ids.map((pid) => result.scores[pid]!));
        const winners = meta.mode === 'coop' ? (result.success === false ? [] : [...this.ids])
          : meta.mode === 'ffa' ? this.ids.filter((pid) => result.scores[pid] === best)
          : [...(teams[result.winner ?? -1] ?? [])];
        hooks.event({ e: 'fx', name: 'finish', data: { winners, winner: result.winner ?? null, success: result.success ?? null } });
      },
      patience: opts.patience ?? 1,
      practice: opts.stock?.part === 'practice',
      isBot: (pid) => self.autos.has(pid),
      skill: (pid) => self.skills.get(pid) ?? 0.5,
    };
    this.guard('create', () => { this.run = opts.logic.create(this.ctx); });
    if (!this.run) throw new Error(`Game ${meta.id} failed to start`);
  }

  private guard(where: string, fn: () => void) {
    try { fn(); } catch (err) {
      this.errors++;
      if (this.opts.onError) this.opts.onError(err, where); else throw err;
      // A game that throws every tick is broken: end it rather than freezing the party.
      if (this.errors > 120 && !this.result && this.run) this.ctx.finish({ scores: {} }, { outro: 0.2, banner: 'TECHNICAL DIFFICULTIES' });
    }
  }

  private addTimer(sec: number, every: number, fn: () => void): Timer {
    const t: TimerEntry = { at: this.time + sec, every, fn, dead: false, cancel() { this.dead = true; } };
    this.timers.push(t);
    return t;
  }

  /** Leave the countdown and start ticking. */
  begin() { if (this.phase === 'ready') { this.phase = 'run'; this.forgetTaps(); } }

  /** Drop presses made while the game stood still (countdown, pause) but keep what is being held: no head start for mashing early. */
  forgetTaps() { for (const p of this.pads.values()) { p.downs = 0; p.ups = 0; p.pending = 0; } }

  /** The room may also name somebody who only watches this game. They have nothing to steer. */
  setAuto(pid: Pid, on: boolean) {
    if (!this.pads.has(pid)) return;
    if (on) { this.autos.add(pid); this.releasePad(pid); } else { this.autos.delete(pid); this.releasePad(pid); }
  }

  private releasePad(pid: Pid) {
    const pad = this.pads.get(pid);
    if (!pad) return;
    pad.x = 0; pad.y = 0; pad.ups |= pad.mask; pad.mask = 0;
  }

  /** Gamepad input from a device. `at` is the game time of the press as seen by the player. */
  input(pid: Pid, x: number, y: number, mask: number, at = this.time) {
    const pad = this.pads.get(pid);
    if (!pad || this.autos.has(pid) || this.phase === 'done') return;
    pad.x = clamp(Number(x) || 0, -1, 1);
    pad.y = clamp(Number(y) || 0, -1, 1);
    const spec = this.specs.get(pid);
    let allowed = 0;
    if (spec?.kind === 'tap') allowed = spec.disabled ? 0 : 1;
    else if (spec?.kind === 'alternate') allowed = 3;
    else if (spec?.kind === 'pad' || spec?.kind === 'tilt') for (const b of spec.buttons ?? []) if (!b.disabled) allowed |= bitOf(b.id);
    mask &= allowed;
    const down = mask & ~pad.mask, up = pad.mask & ~mask;
    pad.mask = mask;
    pad.downs |= down; pad.ups |= up;
    if (down) {
      const t = clamp(at, this.time - 0.25, this.time);
      if (down & 1) pad.aAt = t;
      if (down & 2) pad.bAt = t;
      if (spec?.kind === 'alternate') {
        const side = down & 1 ? 1 : 2;
        if (side !== pad.altSide) { pad.pending++; pad.altSide = side; }
      } else for (let m = down; m; m &= m - 1) pad.pending++;
    }
  }

  /** Discrete action from a device or a bot. Invalid ones are dropped silently. */
  action(pid: Pid, action: Action) {
    if (this.phase !== 'run' || !this.run.onAction) return;
    const spec = this.specs.get(pid);
    const clean = spec && sanitizeAction(spec, action);
    if (clean?.k === 'text' && this.opts.clean) { clean.v = this.opts.clean(clean.v); if (!clean.v) return; }
    if (clean) this.guard('onAction', () => this.run.onAction!(pid, clean));
  }

  step() {
    if (this.phase === 'ready' || this.phase === 'done') return;
    this.time += STEP;
    if (this.early && this.time >= this.bannersFrom) { const ev = this.early; this.early = null; this.opts.hooks.event(ev); }
    if (this.phase === 'run') {
      for (const pid of this.autos) {
        const pad = this.pads.get(pid)!;
        const before = pad.mask;
        if (this.run.bot) {
          pad.a = (before & 1) !== 0; pad.b = (before & 2) !== 0; pad.c = (before & 4) !== 0; pad.d = (before & 8) !== 0;
          this.guard('bot', () => this.run.bot!(pid, pad, STEP));
          const mask = (pad.a ? 1 : 0) | (pad.b ? 2 : 0) | (pad.c ? 4 : 0) | (pad.d ? 8 : 0);
          const down = mask & ~before;
          pad.ups |= before & ~mask; pad.downs |= down; pad.mask = mask;
          for (let m = down; m; m &= m - 1) pad.pending++;
          if (pad.downs & 1) pad.aAt = this.time;
          if (pad.downs & 2) pad.bAt = this.time;
          pad.x = clamp(pad.x || 0, -1, 1); pad.y = clamp(pad.y || 0, -1, 1);
        }
      }
    }
    for (const pad of this.pads.values()) pad.latch();
    if (this.timers.length) {
      for (const t of this.timers.slice()) {
        if (t.dead || this.time < t.at) continue;
        if (t.every) t.at += t.every; else t.dead = true;
        this.guard('timer', t.fn);
      }
      this.timers = this.timers.filter((t) => !t.dead);
    }
    this.guard('tick', () => this.run.tick(STEP));
    if (this.phase === 'outro') {
      this.outroLeft -= STEP;
      if (this.outroLeft <= 0) this.phase = 'done';
    } else {
      const cap = (this.opts.meta.maxTime ?? this.opts.meta.duration * 2 + 20) * this.ctx.patience;
      if (this.time > cap && !this.result) {
        let res: GameResult = { scores: {} };
        this.guard('timeout', () => { if (this.run.timeout) res = this.run.timeout(); });
        this.ctx.finish(res, { banner: "TIME'S UP!" });
      }
    }
  }

  /** State object ready for the DeltaEncoder. `_hud` is reserved for the shell. */
  snapshot(): Record<string, any> {
    return { ...this.run.state, _hud: this.hudState };
  }
}

/** See RunnerOptions.stock. Of every kind there is something for both; only a kind with a single piece has to do for the two of them. */
function share<T>(items: readonly T[], kind: ((item: T) => unknown) | undefined, { part, by }: NonNullable<RunnerOptions['stock']>): readonly T[] {
  const size = new Map<unknown, number>(), nth = new Map<unknown, number>(), of = (item: T) => kind?.(item);
  for (const item of items) size.set(of(item), (size.get(of(item)) ?? 0) + 1);
  return items.filter((item) => {
    const k = of(item), all = size.get(k)!, n = nth.get(k) ?? 0;
    nth.set(k, n + 1);
    return all < 2 || ((n + by) % Math.min(4, all) === 0) === (part === 'practice');
  });
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function cleanStroke(s: any): { c: string; w: number; p: number[] } | null {
  if (!s || typeof s.c !== 'string' || !/^#[0-9a-f]{3,8}$/i.test(s.c) || !isNum(s.w) || !Array.isArray(s.p)) return null;
  const p = s.p.slice(0, 1200).filter(isNum).map((n: number) => Math.round(clamp(n, -50, 1050)));
  if (p.length < 2) return null;
  if (p.length % 2) p.pop();
  return { c: s.c, w: clamp(s.w, 2, 80), p };
}

/** Checks an action against the controller the player is actually looking at. */
export function sanitizeAction(spec: ControllerSpec, action: Action): Action | null {
  switch (action?.k) {
    case 'choice': {
      if (spec.kind !== 'choice' || !Array.isArray(action.v)) return null;
      const open = new Set(spec.options.filter((o) => !o.disabled).map((o) => o.id));
      const v = [...new Set(action.v)].filter((id) => open.has(id)).slice(0, spec.multi ?? 1);
      // An empty list is a pick taken back. Only games that said they can handle one ever get it.
      if (!v.length && (action.v.length || !(spec.clearable || (spec.live && (spec.multi ?? 1) > 1)))) return null;
      return { k: 'choice', v };
    }
    case 'text': {
      if (spec.kind !== 'text' || spec.submitted || typeof action.v !== 'string') return null;
      const v = action.v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e<>]/g, ' ').replace(/\s+/g, ' ').trim();
      if (!spec.numeric) return v ? { k: 'text', v: v.slice(0, spec.maxLen).trimEnd() } : null;
      const n = readNumber(v.slice(0, spec.maxLen * 2)); // the phone counts digits, and there are commas between them
      return n === null ? null : { k: 'text', v: n };
    }
    case 'draw': {
      if (spec.kind !== 'draw' || spec.submitted || !Array.isArray(action.v)) return null;
      const v = action.v.slice(0, spec.maxStrokes ?? 160).map(cleanStroke).filter((s) => s !== null);
      return { k: 'draw', v };
    }
    case 'stroke': {
      if (spec.kind !== 'draw' || !spec.live || spec.submitted) return null;
      const v = cleanStroke(action.v);
      return v ? { k: 'stroke', v } : null;
    }
    case 'undo': return spec.kind === 'draw' && spec.live && !spec.submitted ? { k: 'undo' } : null;
    case 'slide': {
      if (spec.kind !== 'slider' || spec.submitted || !isNum(action.v)) return null;
      return { k: 'slide', v: clamp(action.v, spec.min, spec.max), final: !!action.final };
    }
    case 'swipe': {
      if (spec.kind !== 'swipe') return null;
      const dirs = spec.dirs ?? ['up', 'down', 'left', 'right'];
      return dirs.includes(action.v) ? { k: 'swipe', v: action.v } : null;
    }
    case 'rest': return spec.kind === 'swipe' && spec.rest ? { k: 'rest' } : null;
    case 'aim':
    case 'sling': {
      if (spec.kind !== 'sling' || spec.disabled || !action.v || !isNum(action.v.x) || !isNum(action.v.y)) return null;
      const m = Math.max(1, Math.hypot(action.v.x, action.v.y));
      let { x, y } = action.v;
      x /= m; y /= m;
      if (spec.mode === 'up' && y > 0) y = 0;
      return { k: action.k, v: { x, y } };
    }
    case 'cut': {
      const c = action.v;
      if (spec.kind !== 'cut' || spec.submitted || !c || ![c.x1, c.y1, c.x2, c.y2].every(isNum)) return null;
      const f = (n: number) => clamp(n, -2000, 3000);
      return { k: 'cut', v: { x1: f(c.x1), y1: f(c.y1), x2: f(c.x2), y2: f(c.y2) } };
    }
    case 'pin': {
      if (spec.kind !== 'pin' || spec.submitted || !action.v || !isNum(action.v.x) || !isNum(action.v.y)) return null;
      return { k: 'pin', v: { x: clamp(action.v.x, 0, 1), y: clamp(action.v.y, 0, 1) }, final: !!action.final };
    }
    case 'order': {
      if (spec.kind !== 'order' || spec.submitted || !Array.isArray(action.v)) return null;
      const ids = new Set(spec.items.map((i) => i.id));
      const v = [...new Set(action.v)].filter((id) => ids.has(id));
      return v.length === ids.size ? { k: 'order', v } : null;
    }
    case 'lane': return spec.kind === 'lanes' && Number.isInteger(action.v) && action.v >= 0 && action.v < spec.lanes.length ? { k: 'lane', v: action.v, on: !!action.on } : null;
    case 'shake': return spec.kind === 'shake' && isNum(action.v) ? { k: 'shake', v: clamp(action.v, 0, 1) } : null;
    default: return null;
  }
}
