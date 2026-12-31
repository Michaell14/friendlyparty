/** Decides how often and how richly a game is drawn. No page needed: tests/governor.test.ts plays it through. */
import type { Quality } from './view';

/**
 * Pictures closer together than this are skipped. Screens of 60 to 100 Hz draw every one, 120 Hz every second,
 * 144 Hz every second, 240 Hz every third: 60 to 100 a second everywhere. More costs battery and nobody sees it from a sofa.
 */
export const MIN_GAP_MS = 9.5;

export interface Richness { quality: Quality; scale: number }

const SLOW = 20.5, FAST = 17.6;
/** Battery savers hold every page at 30 pictures a second (33.3 ms), however little there is to draw. */
const SAVER_MIN = 31, SAVER_MAX = 36.5, SLOW_UNDER_SAVER = 38;
/** Survives from one game to the next: the battery is not fuller in the next round. */
let saver = false;
export const forgetSaver = () => { saver = false; };

/** Trades resolution and decoration for frame rate, and climbs back when there is headroom. */
export class Governor {
  emaMs = saver ? 33.3 : 16;
  slowFor = 0;
  private fastFor = 0;
  private best: Richness;
  /** Seconds left to find out whether full quality is just as slow, which means that something else sets the pace. */
  private trial = 0;
  private tried = false;

  constructor(private s: Richness) { this.best = { quality: s.quality, scale: s.scale }; }

  /** Somebody chose a level: that is now the best one to return to. */
  chosen() { this.best = { quality: this.s.quality, scale: this.s.scale }; this.slowFor = this.fastFor = this.trial = 0; this.tried = false; }

  /** One drawn picture, `dt` seconds after the last. True: quality or scale changed. */
  frame(dt: number): boolean {
    this.emaMs += (dt * 1000 - this.emaMs) * 0.05;
    const s = this.s, ms = this.emaMs;
    if (this.trial > 0) {
      if (ms > SAVER_MAX) { this.trial = 0; s.quality = 'low'; s.scale = 0.48; return true; }
      this.trial -= dt;
      if (this.trial <= 0 && ms > SAVER_MIN) saver = true;
      return false;
    }
    if (saver && ms < SLOW) saver = false;
    if (ms > (saver ? SLOW_UNDER_SAVER : SLOW)) { this.slowFor += dt; this.fastFor = 0; }
    else if (ms < FAST) { this.fastFor += dt; this.slowFor = Math.max(0, this.slowFor - dt); }
    else { this.slowFor = Math.max(0, this.slowFor - dt * 0.5); this.fastFor = 0; }
    if (this.slowFor > 1.1) {
      this.slowFor = 0;
      if (s.scale > 0.86) s.scale = 0.8; else if (s.quality === 'high') s.quality = 'medium'; else if (s.scale > 0.66) s.scale = 0.62; else if (s.quality === 'medium') s.quality = 'low'; else if (s.scale > 0.5) s.scale = 0.48;
      else if (!saver && !this.tried && ms > SAVER_MIN && ms < SAVER_MAX) { this.tried = true; this.trial = 2.5; s.quality = this.best.quality; s.scale = this.best.scale; }
      else return false;
      return true;
    }
    if (this.fastFor > 12 && s.scale < 0.8 && s.quality !== 'low') { this.fastFor = 0; s.scale = 0.8; return true; }
    return false;
  }
}
