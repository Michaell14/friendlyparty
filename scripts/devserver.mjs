/** Shared dev server for harness, screenshots and real parties (port 5199). Picks up edits and new files; never reloads a page by itself. */
process.env.PORT ??= '5199';
process.env.FP_NO_RELOAD = '1';
await import('../server/dev.mjs');
