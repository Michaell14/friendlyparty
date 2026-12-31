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

export function AlbumKey({ now }: { now: boolean }) {
  const f = shell.value?.finale, count = f?.album.filter((c) => c !== null).length ?? 0, [failed, setFailed] = useState(false);
  const due = useMoments([cues(f?.awards.length ?? 0).album + AFTER_TV]) > 0 || now, there = due && count > 0;
  useEffect(() => { if (there) void load().catch(() => {}); }, [there]);
  if (!there) return null;
  const open = () => { setFailed(false); load().then(() => openSheet('album'), () => setFailed(true)); };
  return (
    <button type="button" class="rm-album-key" aria-haspopup="dialog" onClick={press(open)}>
      <Icon name="photos" /><b>Tonight’s album</b><span>{failed ? 'Try again' : plural(count, 'photo')}</span>
    </button>
  );
}
