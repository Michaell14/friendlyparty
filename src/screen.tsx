/** Screens that are downloaded when they are needed, and what people see when that fails. */
import type { ComponentType } from 'preact';
import { lazy } from 'preact/compat';
import { useEffect, useState } from 'preact/hooks';
import { reachable, reloadOnce, settled } from '@/engine/reload';

type Page<P> = { default: ComponentType<P> };
/**
 * A screen that is downloaded when it is needed. If that fails, the page is most likely from before an update or the Wi-Fi blinked, and
 * loading everything again helps. That happens by itself once for every `name`; after that, somebody has to press a button.
 */
export function load<P = {}>(name: string, get: () => Promise<Page<P>>) {
  let coming: Promise<Page<P>> | null = null;
  const fetch = () => coming ??= get().then((page) => { settled(name); return page; }, async (err: unknown): Promise<Page<P>> => {
    console.error(err);
    return (await reloadOnce(name)) ? new Promise<Page<P>>(() => { /* the page is on its way out */ }) : { default: Broken };
  });
  return { Screen: lazy(fetch) as unknown as ComponentType<P>, fetch };
}

/** A piece of a screen that works without it, such as a picture. If it does not come, its place stays empty and the rest goes on. */
export const part = <P,>(get: () => Promise<Page<P>>) => lazy(() => get().catch((err: unknown): Page<P> => { console.error(err); return { default: () => null }; })) as unknown as ComponentType<P>;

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
