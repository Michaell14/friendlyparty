/**
 * Performance budgets. Tests and the dev harness fail a minigame that goes over any of these,
 * so "smooth on a mid-range laptop and a five-year-old phone" stays true as games are added.
 */
export const BUDGET = {
  /** Average bytes of one delta snapshot, 8 players. ~30/s of these go to every screen. */
  snapshotAvgBytes: 2600,
  /** Largest single snapshot after the first full one. */
  snapshotMaxBytes: 24_000,
  /** First full snapshot (level data included). */
  snapshotFullBytes: 60_000,
  /** Mean server time per 60 Hz tick with 8 players, in ms. One core must host many rooms. */
  tickAvgMs: 0.35,
  /** Controller messages to one phone, per second, averaged over the game. */
  controlPerSecond: 8,
  /** CPU time of view.frame() per rendered frame in ms, averaged, measured in the harness. */
  frameAvgMs: 6,
  /** Three.js draw calls / triangles per frame. */
  drawCalls: 220,
  triangles: 260_000,
} as const;
