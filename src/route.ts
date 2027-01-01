/** Tiny router: '/', '/tv', '/tv/CODE' (extra screen) and '/CODE' (join). */
import { effect, signal } from '@preact/signals';

export type Route = { page: 'home' } | { page: 'tv'; code: string | null } | { page: 'join'; code: string };

function parse(path: string): Route {
  const [a = '', b = ''] = path.split('/').filter(Boolean).map((s) => s.toUpperCase());
  if (a === 'TV') return { page: 'tv', code: /^[A-Z]{4}$/.test(b) ? b : null };
  if (/^[A-Z]{4}$/.test(a)) return { page: 'join', code: a };
  return { page: 'home' };
}

export const route = signal<Route>(parse(location.pathname));
export function navigate(path: string, replace = false) {
  history[replace ? 'replaceState' : 'pushState'](null, '', path);
  route.value = parse(path);
}
/** The party this device opened last, so the front page can offer the way back after a closed tab. */
const LAST = 'fp:last', FRESH = 3 * 3600_000;
export function lastParty(): string | null {
  try {
    const [code = '', at = '0'] = (localStorage.getItem(LAST) ?? '').split('|');
    return Date.now() - Number(at) < FRESH && localStorage.getItem(`fp:seat:${code}`) ? code : null;
  } catch { return null; }
}
effect(() => {
  const r = route.value;
  if (r.page === 'join') try { localStorage.setItem(LAST, `${r.code}|${Date.now()}`); } catch { /* private mode */ }
});
addEventListener('popstate', () => { route.value = parse(location.pathname); });

/** The server is a computer in this very home, not one on the internet. */
export const atHome = /^(\[.*|(127|10)(\.\d+){3}|(192\.168|169\.254|172\.(1[6-9]|2\d|3[01]))(\.\d+){2}|[^.]+)$|\.local$/i.test(location.hostname);

/** Computers with a real keyboard show the big picture with the controls, in half a screen too. */
export const isLaptop = () => matchMedia('(pointer: fine) and (min-width: 640px)').matches && !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
/** What this device was told to do; players can switch "show the TV on this device" on or off. */
export const showPicture = signal(isLaptop());
