/** The way into tonight's photos. It turns up when the TV opens its album, so the phone never tells first. */
import type { ComponentType } from 'preact';
import { lazy } from 'preact/compat';
import { useEffect, useState } from 'preact/hooks';
import { shell } from '@/engine/net';
import { cues } from '@/shared/night';
import { Icon } from './icons';
import { AFTER_TV, openSheet, press, useMoments } from './parts';
import { plural } from './words';
import './albumkey.css';

const load = () => import('./Album');
/** Most of an evening nobody needs this, so it is not in the first load. */
export const AlbumSheet = lazy(() => load().then((m) => ({ default: m.Album as ComponentType }))) as unknown as ComponentType;

/** `now`: without waiting for the TV. `short`: next to another key. */
export function AlbumKey({ now, short }: { now: boolean; short?: boolean }) {
  const f = shell.value?.finale, count = f?.album.filter((c) => c !== null).length ?? 0, [failed, setFailed] = useState(false);
  const due = useMoments([f ? cues(f).album + AFTER_TV : Infinity]) > 0 || now, there = due && count > 0;
  useEffect(() => { if (there) void load().catch(() => {}); }, [there]);
  if (!there) return null;
  const open = () => { setFailed(false); load().then(() => openSheet('album'), () => setFailed(true)); };
  return (
    <button type="button" class="rm-album-key" aria-haspopup="dialog" aria-label={`Tonight’s album, ${plural(count, 'photo')}`} onClick={press(open)}>
      <Icon name="photos" /><b>{short ? 'Album' : 'Tonight’s album'}</b><span>{failed ? 'Try again' : short ? count : plural(count, 'photo')}</span>
    </button>
  );
}
