import { Suspense } from 'preact/compat';
import { useEffect, useLayoutEffect } from 'preact/hooks';
import { useFullAudio, usePhoneAudio } from '@/engine/audio';
import { createParty, joinParty, shell, status, stop, watchParty, you } from '@/engine/net';
import { isLaptop, route, showPicture } from './route';
import { load } from './screen';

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

export function App() {
  const r = route.value;
  const key = r.page === 'home' ? '' : `${r.page}/${r.code ?? ''}`;
  useEffect(() => {
    if (r.page === 'home') {
      if (location.pathname !== '/') history.replaceState(null, '', '/'); // an address that leads nowhere ends up here too
      stop();
      return;
    }
    if (r.page === 'join') { if (showPicture.peek()) void laptop(); joinParty(r.code, showPicture.peek()); }
    else if (r.code) watchParty(r.code);
    else createParty();
  }, [key]);

  // Without a party there is no picture. Whatever is wrong is said once, not on both halves of the window.
  const party = shell.value !== null && status.value !== 'failed';
  let screen, remote = false;
  if (r.page === 'home') { screen = <Home />; remote = !isLaptop(); }
  // A TV that took a seat, or a player on a computer: picture and controls together.
  else if (r.page === 'tv' ? you.value !== null : showPicture.value && party) screen = <LaptopApp />;
  else if (r.page === 'tv') screen = <TvApp />;
  else { screen = <PhoneApp />; remote = true; }
  // Whatever is only a remote gets by with 80 KB of small sounds. The full set, more than a megabyte, belongs to the picture.
  useLayoutEffect(() => { (remote ? usePhoneAudio : useFullAudio)(); }, [remote]);
  return <Suspense fallback={<Loading />}>{screen}</Suspense>;
}
