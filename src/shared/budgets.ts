/**
 * Performance budgets that a machine checks: the tests fail a minigame that goes over, the build a page that grows too heavy.
 * So "smooth on a mid-range laptop and a five-year-old phone" stays true as games are added. What to keep to when drawing is in docs/GAME_GUIDE.md.
 */
export const BUDGET = {
  /** What one screen receives per second with 8 players, before compression, in KB: average snapshot times the game's snapHz. */
  snapshotKbPerSecond: 55,
  /** Largest single snapshot after the first full one. */
  snapshotMaxBytes: 24_000,
  /** First full snapshot (level data included). */
  snapshotFullBytes: 60_000,
  /** Mean server time per 60 Hz tick with 8 players, in ms. One core must host many rooms. */
  tickAvgMs: 0.35,
  /** Controller messages to one phone, per second, averaged over the game. */
  controlPerSecond: 8,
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
