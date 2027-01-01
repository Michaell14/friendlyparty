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
  triangles: 300_000,
  /**
   * Running cost. A full party (1 TV + 8 phones) for an hour, compressed, all traffic leaving the server.
   * At typical cloud prices ($0.02–0.10 per GB) that keeps an hour of play well under one cent.
   */
  partyHourMb: 80,
  /**
   * Everything a phone downloads before somebody can type their name (JS + CSS + fonts, compressed). Characters, games and controllers come
   * right after it. The build stops when this or one of the next two is exceeded, and tests/firstload.test.ts names whoever let a game in.
   */
  phoneFirstLoadKb: 85,
  /** Same for the TV up to the lobby, without audio and 3D (those load when needed). */
  tvFirstLoadKb: 200,
  /** Same for the front page. Many people open it on a phone to type the code. */
  homeFirstLoadKb: 130,
} as const;
