import { lazy, Suspense } from 'preact/compat';
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { createParty, joinParty, shell, status, stop, watchParty, you } from '@/engine/net';
import { reachable, reloadOnce, settled } from '@/engine/reload';
import { route, showPicture } from './route';

type Page = { default: () => preact.ComponentChild };
/**
 * A screen that is downloaded when it is needed. If that fails, the page is most likely from before an update or the Wi-Fi blinked, and
 * loading everything again helps. That happens by itself once for every screen; after that, somebody has to press a button.
 */
function load(name: string, get: () => Promise<Page>) {
  let coming: Promise<Page> | null = null;
  const fetch = () => coming ??= get().then((page) => { settled(name); return page; }, async (err: unknown): Promise<Page> => {
    console.error(err);
    return (await reloadOnce(name)) ? new Promise<Page>(() => { /* the page is on its way out */ }) : { default: Broken };
  });
  return { Screen: lazy(fetch), fetch };
}

// Three separate downloads: a phone never fetches the TV's code and the other way round.
const { Screen: Home } = load('home', () => import('@/shell/Home'));
const { Screen: TvApp } = load('tv', () => import('@/shell/TvApp'));
const { Screen: PhoneApp } = load('phone', () => import('@/phone/PhoneApp'));
const { Screen: LaptopApp, fetch: laptop } = load('laptop', () => import('@/phone/LaptopApp'));

/** The logo from index.html, which is there before any of this code. It shows itself after a second, so quick loading never flashes it. */
const boot = document.getElementById('boot');
function Loading() {
  useLayoutEffect(() => { if (boot) boot.hidden = false; return () => { if (boot) boot.hidden = true; }; }, []);
  return null;
}

function Broken() {
  const [state, set] = useState<'idle' | 'busy' | 'offline'>('idle');
  const again = async () => { set('busy'); if (await reachable()) location.reload(); else set('offline'); };
  useEffect(() => { addEventListener('online', again); return () => removeEventListener('online', again); }, []);
  return (
    <div class="broken" role="alert">
      <img src="/favicon.svg" alt="" width="120" height="120" />
      <h1 class="display">This page did not load.</h1>
      <p>{state === 'offline' ? 'Still no connection. Check your Wi-Fi.' : 'That happens. Another try mostly helps.'}</p>
      <button type="button" class="display" aria-disabled={state === 'busy'} onClick={() => { if (state !== 'busy') void again(); }}>{state === 'busy' ? 'Trying…' : 'Try again'}</button>
    </div>
  );
}

export function App() {
  const r = route.value;
  const key = r.page === 'home' ? '' : `${r.page}/${r.code ?? ''}`;
  useEffect(() => {
    if (r.page === 'home') { stop(); return; }
    if (r.page === 'join') { if (showPicture.peek()) void laptop(); joinParty(r.code, showPicture.peek()); }
    else if (r.code) watchParty(r.code);
    else createParty();
  }, [key]);

  // Without a party there is no picture. Whatever is wrong is said once, not on both halves of the window.
  const party = shell.value !== null && status.value !== 'failed';
  let screen;
  if (r.page === 'home') screen = <Home />;
  // A TV that took a seat, or a player on a computer: picture and controls together.
  else if (r.page === 'tv' ? you.value !== null : showPicture.value && party) screen = <LaptopApp />;
  else screen = r.page === 'tv' ? <TvApp /> : <PhoneApp />;
  return <Suspense fallback={<Loading />}>{screen}</Suspense>;
}
