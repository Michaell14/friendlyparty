/** Buffers server snapshots and produces a smooth state for "now minus a little". */
import { createInterpolator } from '@/shared/interp';
import type { GameEvent } from '@/shared/runner';
import type { GameMeta } from '@/shared/types';

interface Snap { time: number; state: any }

export class SnapshotBuffer {
  private snaps: Snap[] = [];
  private events: { time: number; ev: GameEvent }[] = [];
  private mix: ReturnType<typeof createInterpolator>;
  private delay: number;
  private interval: number;
  /** Game time currently on screen. */
  time = 0;
  private started = false;

  constructor(meta: GameMeta) {
    this.interval = 1 / (meta.snapHz ?? 30);
    this.delay = this.interval * 1.6 + 0.012;
    this.mix = createInterpolator({ snapDist: meta.snapDist ?? (meta.view === '3d' ? 5 : 260), lerp: meta.lerp, lerpAngles: meta.lerpAngles });
  }

  push(time: number, delta: Record<string, any>, full: boolean) {
    const last = this.snaps[this.snaps.length - 1];
    if (!last && !full) return; // wait for a complete picture
    // Unchanged keys keep their object identity, which lets the interpolator skip them.
    const state = full ? delta : { ...last!.state, ...delta };
    if (last && time <= last.time) { last.state = state; return; } // countdown and pause: time stands still
    this.snaps.push({ time, state });
    if (this.snaps.length > 40) this.snaps.splice(0, this.snaps.length - 40);
  }

  pushEvent(time: number, ev: GameEvent) { this.events.push({ time, ev }); }

  get ready() { return this.snaps.length > 0; }
  /** Most recent raw state, un-delayed. */
  get latest(): any { return this.snaps[this.snaps.length - 1]?.state; }

  /** Move the playhead. Returns the events that became due. */
  advance(dt: number): GameEvent[] {
    const newest = this.snaps[this.snaps.length - 1];
    if (!newest) return [];
    const target = newest.time - this.delay;
    if (!this.started) { this.time = Math.max(0, target); this.started = true; } else {
      this.time += dt;
      const off = target - this.time;
      // Small drift is absorbed invisibly by running a few percent fast or slow; big gaps jump.
      if (off > 0.35 || off < -0.35) this.time = target;
      else this.time += off * Math.min(1, dt * 2.5);
      this.time = Math.min(Math.max(this.time, 0), newest.time);
    }
    const due: GameEvent[] = [];
    if (this.events.length) {
      const keep: typeof this.events = [];
      // What happened between two snapshots is told when the second one is on screen, so that an event never speaks of something
      // the state does not know yet. Sounds and banners do not look at the state and come on time.
      const shown = Math.min(this.time, this.snaps[this.at()]!.time);
      for (const e of this.events) if (e.time <= (e.ev.e === 'fx' ? shown : this.time) + 0.001 || newest.time === 0) due.push(e.ev); else keep.push(e);
      this.events = keep;
    }
    return due;
  }

  /** Index of the snapshot the playhead has reached. */
  private at() {
    let i = this.snaps.length - 1;
    while (i > 0 && this.snaps[i]!.time > this.time) i--;
    return i;
  }

  /** Interpolated state at the playhead. */
  sample(): any {
    const s = this.snaps, i = this.at();
    const a = s[i]!, b = s[i + 1];
    if (i > 2) s.splice(0, i - 1);
    if (!b) return a.state;
    const k = (this.time - a.time) / Math.max(1e-6, b.time - a.time);
    return k <= 0 ? a.state : this.mix(a.state, b.state, Math.min(1, k));
  }
}
