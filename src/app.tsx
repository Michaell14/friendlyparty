import { lazy, Suspense } from 'preact/compat';
import { useEffect } from 'preact/hooks';
import { createParty, joinParty, stop, watchParty, you } from '@/engine/net';
import { route, showPicture } from './route';

// Three separate downloads: a phone never fetches the TV's code and the other way round.
const Home = lazy(() => import('@/shell/Home'));
const TvApp = lazy(() => import('@/shell/TvApp'));
const PhoneApp = lazy(() => import('@/phone/PhoneApp'));
const LaptopApp = lazy(() => import('@/phone/LaptopApp'));

export function App() {
  const r = route.value;
  const key = r.page === 'home' ? '' : `${r.page}/${r.code ?? ''}`;
  useEffect(() => {
    if (r.page === 'home') { stop(); return; }
    if (r.page === 'join') joinParty(r.code, showPicture.peek());
    else if (r.code) watchParty(r.code);
    else createParty();
  }, [key]);

  let screen;
  if (r.page === 'home') screen = <Home />;
  // A TV that took a seat, or a player on a computer: picture and controls together.
  else if (r.page === 'tv' ? you.value !== null : showPicture.value) screen = <LaptopApp />;
  else screen = r.page === 'tv' ? <TvApp /> : <PhoneApp />;
  return <Suspense fallback={null}>{screen}</Suspense>;
}
