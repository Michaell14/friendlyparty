/**
 * Loading the page again is the last resort, for a browser whose network has got stuck or a page from before an update. Without a server it
 * would end on the browser's own error page, so the server is asked first; and it happens by itself only once per trouble.
 */
export async function reachable(ms = 3000): Promise<boolean> {
  const stop = new AbortController(), id = setTimeout(() => stop.abort(), ms);
  try { return (await fetch('/favicon.svg', { method: 'HEAD', cache: 'no-store', signal: stop.signal })).ok; } catch { return false; } finally { clearTimeout(id); }
}

const KEY = (why: string) => `fp:reloaded:${why}`;
/** Forget the last reload: whatever was wrong is fine again. */
export function settled(why: string) { try { sessionStorage.removeItem(KEY(why)); } catch { /* private mode */ } }
/** For how long, in ms, the trouble had been going on when it made this page reload; for the page that comes after. 0 if it did not. */
export function troubled(why: string): number {
  try { const at = Number(sessionStorage.getItem(KEY(why))), ms = Date.now() - at; return at && ms > 0 && ms < 60_000 ? ms : 0; } catch { return 0; }
}
/** `since`: when it began, in performance.now() ms. True when the page is on its way out. False: already tried, nobody there, or a browser that could not remember having tried. */
export async function reloadOnce(why: string, still: () => boolean = () => true, since = performance.now()): Promise<boolean> {
  try { if (sessionStorage.getItem(KEY(why))) return false; } catch { return false; }
  if (!(await reachable()) || !still()) return false;
  try { sessionStorage.setItem(KEY(why), String(Math.round(Date.now() - (performance.now() - since)))); } catch { return false; }
  location.reload();
  return true;
}
