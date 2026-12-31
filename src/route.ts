/** Tiny router: '/', '/tv', '/tv/CODE' (extra screen) and '/CODE' (join). */
import { signal } from '@preact/signals';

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
addEventListener('popstate', () => { route.value = parse(location.pathname); });

/** Computers with a real keyboard and a wide window show the big picture next to the controls. */
export const isLaptop = () => matchMedia('(pointer: fine) and (min-width: 860px)').matches && !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
/** What this device was told to do; players can switch "show the TV on this device" on or off. */
export const showPicture = signal(isLaptop());
